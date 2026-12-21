"""Disposable loopback-only integration stack. Run from the repository root.
No hosted URLs, credentials, mounts or deployment actions are accepted.
"""

import base64
import contextlib
import hashlib
import hmac
import http.client
import http.server
import json
import os
import re
import secrets
import shutil
import signal
import subprocess as sp
import tempfile
import threading
import time
from pathlib import Path

HOST = "127.0.0.1"
APP = "http://127.0.0.1:3571"
API = "http://127.0.0.1:3572"
PG = "postgres:17-alpine"
AUTH = "supabase/gotrue:v2.177.0"
REST = "postgrest/postgrest:v13.0.4"
DOCKER = ["docker", "--host=unix:///var/run/docker.sock"]
CLEAN = {"PATH": os.environ["PATH"], "HOME": os.environ["HOME"], "NEXT_TELEMETRY_DISABLED": "1"}
SECRET = secrets.token_hex(32)


def token(role):
    def b64(v):
        return base64.urlsafe_b64encode(v).rstrip(b"=")

    payload = json.dumps({"role": role, "iss": "supabase", "exp": int(time.time()) + 14400}).encode()
    data = b64(b'{"alg":"HS256","typ":"JWT"}') + b"." + b64(payload)
    return (data + b"." + b64(hmac.digest(SECRET.encode(), data, hashlib.sha256))).decode()


ANON, SERVICE = token("anon"), token("service_role")


def docker(*args, env=None, data=None):
    result = sp.run(
        [*DOCKER, *args],
        env={**CLEAN, **(env or {})},
        input=data,
        check=False,
        text=True,
        capture_output=True,
        timeout=60,
    )
    if result.returncode:
        raise RuntimeError(result.stderr.replace(SECRET, "[local key]")[:600])
    return result.stdout.strip()


def wait_for(probe, label, seconds=30):
    deadline = time.monotonic() + seconds
    while True:
        try:
            if probe():
                return
        except (OSError, http.client.HTTPException, RuntimeError):
            pass
        if time.monotonic() > deadline:
            raise RuntimeError(label + " did not start")
        time.sleep(0.25)


def request(port, method, path, data=None, headers=None):
    conn = http.client.HTTPConnection(HOST, port, timeout=8)
    try:
        conn.request(method, path, data, headers or {})
        r = conn.getresponse()
        return r.status, r.read(), r.getheaders()
    finally:
        conn.close()


# The SDK expects a single origin. Only strip gateway prefixes. GoTrue
# verifies passwords and issues tokens. PostgREST validates each signed JWT.
class Gateway(http.server.BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def forward(self):
        if self.headers.get("Origin") not in (None, APP):
            return self.send_error(403)
        prefix = next((s for s in ["/auth/v1/", "/rest/v1/"] if self.path.startswith(s)), None)
        if not prefix:
            return self.send_error(404)
        if self.command == "OPTIONS":
            status, body, out = 204, b"", []
        else:
            data = self.rfile.read(int(self.headers.get("Content-Length", 0)))
            headers = {
                k: v
                for k, v in self.headers.items()
                if k.lower() not in ("host", "connection", "accept-encoding", "origin")
            }
            status, body, out = request(
                3573 if prefix.startswith("/auth") else 3574,
                self.command,
                self.path[len(prefix) - 1 :],
                data,
                headers,
            )
            if status >= 400:
                try:
                    print(
                        "Upstream",
                        self.command,
                        self.path.split("?")[0],
                        status,
                        json.loads(body).get("code"),
                        flush=True,
                    )
                except ValueError:
                    pass
        self.send_response(status)
        for k, v in out:
            if k.lower() in (
                "content-type",
                "content-range",
                "preference-applied",
                "x-supabase-api-version",
            ):
                self.send_header(k, v)
        self.send_header("Access-Control-Allow-Origin", APP)
        self.send_header(
            "Access-Control-Allow-Headers", self.headers.get("Access-Control-Request-Headers", "")
        )
        self.send_header("Access-Control-Allow-Methods", "GET, POST, PATCH, OPTIONS")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    do_HEAD = do_GET = do_POST = do_PATCH = do_OPTIONS = forward


def fixture():
    schema = Path("supabase/schema.sql").read_text()

    def extract(pattern):
        return re.search(pattern, schema, flags=re.DOTALL)[0]

    project = extract(r"create table if not exists public\.projects \(.*?\n\);")
    policies = [
        extract('create policy "' + name + '"[^;]*;')
        for name in ["Users can read own profile", "Public can read published projects"]
    ]
    return "\n".join(
        [
            Path("scripts/fixtures/alpha-v31-2-prerequisites.sql").read_text(),
            project,
            Path("scripts/fixtures/project-sessions.sql").read_text(),
            *policies,
            Path("supabase/ALPHA_V31_2_CONVENTION_DIRECTORY_RUN_THIS.sql").read_text(),
            Path("supabase/migrations/20261218_project_sessions.sql").read_text(),
            """alter table events add column slug text, add column state_code text,
          add column next_stop_asset_status text, add column next_stop_asset_url text;
        alter table con_preps add column status text, add column owner_user_id uuid,
          add column created_at timestamptz default now();
        grant select on con_preps, events to service_role;
        grant select(slug,published,convention_edition_id) on events to anon,authenticated;
        alter table events enable row level security;
        create policy event_public on events for select using (published);
        grant select,update on projects,profiles,project_deployments,session_referees,sessions to service_role;
        grant insert on sessions to service_role;
        create role authenticator noinherit login;
        grant anon, authenticated, service_role to authenticator;
        create role supabase_auth_admin login;
        alter schema auth owner to supabase_auth_admin;
        alter function auth.uid() owner to supabase_auth_admin;
        alter function auth.jwt() owner to supabase_auth_admin;
        alter role supabase_auth_admin set search_path=auth;
        grant create on database postgres to supabase_auth_admin;
        """,
            Path("supabase/migrations/20261219_donk_toss_tournaments.sql").read_text(),
            Path("supabase/migrations/20261220_donk_toss_display.sql").read_text(),
            Path("supabase/migrations/20261221_donk_toss_reviews.sql").read_text(),
        ]
    )


@contextlib.contextmanager
def stack():
    with contextlib.ExitStack() as closer:

        def run(image, flags, env):
            cid = docker(
                "run",
                "-d",
                "--pull=never",
                *flags,
                *(arg for name in env for arg in ("-e", name)),
                image,
                *(["-c", "listen_addresses=127.0.0.1"] if image == PG else []),
                env=env,
            )

            def clean():
                if docker("inspect", "-f", "{{.State.Running}}", cid) == "false":
                    out = sp.run(
                        [*DOCKER, "logs", "--tail=4", cid], text=True, capture_output=True, check=False
                    )
                    print((out.stdout + out.stderr).replace(SECRET, "[redacted]")[-900:])
                docker("rm", "-f", "-v", cid)

            closer.callback(clean)
            return cid

        pg = run(
            PG,
            ["-p", HOST + ":3573:9999", "-p", HOST + ":3574:3000", "--tmpfs", "/var/lib/postgresql/data"],
            {"POSTGRES_HOST_AUTH_METHOD": "trust"},
        )

        def sql(statement):
            return docker(
                "exec",
                "-i",
                pg,
                "psql",
                "-XqAt",
                "-v",
                "ON_ERROR_STOP=1",
                "-h",
                HOST,
                "-U",
                "postgres",
                data=statement,
            )

        wait_for(lambda: sql("select 1") == "1", "Postgres")
        sql(fixture())
        # Only the two API ports are bound to host loopback. No exposed PG port.
        flags = ["--network=container:" + pg]
        run(
            AUTH,
            flags,
            {
                "GOTRUE_API_HOST": "0.0.0.0",
                "GOTRUE_API_PORT": "9999",
                "API_EXTERNAL_URL": API,
                "GOTRUE_DB_DRIVER": "postgres",
                "GOTRUE_DB_DATABASE_URL": "postgres://supabase_auth_admin@127.0.0.1/postgres?sslmode=disable",
                "GOTRUE_SITE_URL": APP,
                "GOTRUE_JWT_SECRET": SECRET,
                "GOTRUE_JWT_AUD": "authenticated",
                "GOTRUE_JWT_DEFAULT_GROUP_NAME": "authenticated",
                "GOTRUE_JWT_ADMIN_ROLES": "service_role",
                "GOTRUE_DISABLE_SIGNUP": "true",
                "GOTRUE_EXTERNAL_EMAIL_ENABLED": "true",
                "GOTRUE_RATE_LIMIT_TOKEN_VERIFICATIONS": "200",
            },
        )
        run(
            REST,
            flags,
            {
                "PGRST_DB_URI": "postgres://authenticator@127.0.0.1/postgres?sslmode=disable",
                "PGRST_DB_SCHEMAS": "public",
                "PGRST_DB_ANON_ROLE": "anon",
                "PGRST_JWT_SECRET": SECRET,
            },
        )
        wait_for(lambda: request(3573, "GET", "/health")[0] == 200, "GoTrue", 30)
        wait_for(lambda: request(3574, "GET", "/public_project_sessions")[0] == 200, "PostgREST")
        server = http.server.ThreadingHTTPServer((HOST, 3572), Gateway)
        threading.Thread(target=server.serve_forever, daemon=True).start()
        closer.callback(server.server_close)
        closer.callback(server.shutdown)
        print("Local Auth, PostgREST and PostgreSQL ready", flush=True)
        users = []
        for index, role in enumerate(["admin", "editor", "viewer", "viewer", "viewer", "viewer", "viewer"]):
            email = f"player{index}@example.invalid"
            password = secrets.token_urlsafe()
            status, data, _ = request(
                3573,
                "POST",
                "/admin/users",
                json.dumps({"email": email, "password": password, "email_confirm": True}),
                {"Authorization": "Bearer " + SERVICE, "Content-Type": "application/json"},
            )
            assert status in (200, 201), status
            uid = json.loads(data)["id"]
            sql(f"insert into profiles values ('{uid}','{role}')")
            users.append({"id": uid, "email": email, "password": password})
        yield sql, users

        # Never export fixture credentials. Exercise logical recovery entirely
        # inside this disposable PostgreSQL container with its existing roles.
        digest = """
        select md5(jsonb_agg(to_jsonb(a) order by session_id,seq)::text) from toss.actions a;
        select md5(jsonb_agg(to_jsonb(m) order by session_id,slot)::text) from toss.matches m;
        select md5(jsonb_agg(to_jsonb(t) order by session_id)::text) from toss.tournaments t;
        select count(*) from toss.tournaments where signed_at is not null;
        """
        before = sql(digest)
        docker(
            "exec",
            pg,
            "sh",
            "-ec",
            "set -o pipefail; createdb -U postgres recovery_test; "
            "pg_dump -U postgres -Fc postgres | pg_restore -U postgres -e -d recovery_test",
        )
        restored = docker(
            "exec",
            "-i",
            pg,
            "psql",
            "-XqAt",
            "-v",
            "ON_ERROR_STOP=1",
            "-U",
            "postgres",
            "-d",
            "recovery_test",
            data=digest,
        )
        assert before == restored, "Recovered receipts or results differ"
        print("Disposable logical restore matched every journal entry, match and tournament", flush=True)


@contextlib.contextmanager
def application(*, public_enabled):
    # Prevent .env files, provider keys, unrelated caches or a configured
    # deployment URL from entering this build.
    with tempfile.TemporaryDirectory(prefix="donk-test-", dir=Path.cwd().parent) as tmp:
        out = Path(tmp)
        for name in ["src", "public"]:
            shutil.copytree(name, out / name)
        for name in [
            "package.json",
            "package-lock.json",
            "tsconfig.json",
            "next.config.ts",
            "postcss.config.js",
            "tailwind.config.ts",
            "next-env.d.ts",
        ]:
            shutil.copyfile(name, out / name)
        (out / "node_modules").symlink_to(Path("node_modules").resolve())
        env = {
            **CLEAN,
            "NEXT_PUBLIC_SUPABASE_URL": API,
            "NEXT_PUBLIC_SUPABASE_ANON_KEY": ANON,
        }
        if public_enabled:
            env["DONK_TOSS_PUBLIC_ENABLED"] = "true"
        print("Building an isolated copy", flush=True)
        sp.run(
            ["node_modules/.bin/next", "build", "--webpack"],
            cwd=tmp,
            env=env,
            stdout=sp.DEVNULL,
            check=True,
            timeout=240,
        )
        process = sp.Popen(
            ["node_modules/.bin/next", "start", "--hostname", HOST, "--port", "3571"],
            cwd=tmp,
            env={**env, "SUPABASE_SERVICE_ROLE_KEY": SERVICE},
            start_new_session=True,
        )
        try:
            wait_for(lambda: process.poll() is None and request(3571, "GET", "/login")[0] == 200, "Next")
            yield
        finally:
            if process.poll() is None:
                os.killpg(process.pid, signal.SIGTERM)
                process.wait(timeout=15)
