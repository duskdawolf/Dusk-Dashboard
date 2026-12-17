// All SQL runs via stdin in a new local PostgreSQL container. No URL, port,
// production data mount, inherited Docker context or external network.
import { spawn, spawnSync } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";
import { once } from "node:events";

const env = { PATH: process.env.PATH };
const local = "--host=unix:///var/run/docker.sock";
function docker(args, input) {
  const r = spawnSync("docker", [local, ...args], { input, env, encoding: "utf8", timeout: 30000 });
  if (r.error || r.status !== 0) throw r.error ?? new Error(r.stderr || r.stdout);
  return r.stdout.trim();
}

let container;
export async function start() {
  container = docker(["run", "-d", "--rm", "--network=none", "--pull=never",
    "--tmpfs", "/var/lib/postgresql/data", "-e", "POSTGRES_HOST_AUTH_METHOD=trust",
    "postgres:17-alpine", "-c", "listen_addresses="]);
  for (let i = 0; i < 80; i++) {
    try {
      // Wait for the permanent postmaster, not the initdb bootstrap server.
      if (docker(["exec", container, "cat", "/proc/1/comm"]) === "postgres" &&
          sql("select 1") === "1") return;
    } catch { /* initializing */ }
    await wait(200);
  }
  throw new Error("Isolated PostgreSQL failed to start");
}

export function stop() {
  if (container) docker(["stop", "-t", "3", container]);
}

function psql() {
  if (!container) throw new Error("Missing isolated database");
  return ["exec", "-i", container, "psql", "-XqAt", "-U", "postgres",
    "-v", "ON_ERROR_STOP=on", "-v", "VERBOSITY=verbose"];
}
export function sql(input) {
  return docker(psql(), input);
}

// Keep the first transaction open, then prove that a different backend
// is actually blocked on it. A merely sequential replay must fail this test.
export async function race(statement, competingStatement = statement) {
  const clients = [];
  const connect = () => {
    const proc = spawn("docker", [local, ...psql()], { env, timeout: 20000 });
    clients.push(proc);
    let output = "", errors = "";
    proc.stdout.on("data", data => { output += data; });
    proc.stderr.on("data", data => { errors += data; });
    const done = once(proc, "close");
    return {
      proc,
      result: async () => {
        const [code] = await done;
        if (code !== 0) throw new Error(errors || "psql exited");
        return output.trim();
      },
    };
  };
  try {
    const a = connect();
    a.proc.stdin.write("begin;\n" + statement + "\n");
    await once(a.proc.stdout, "data", { signal: AbortSignal.timeout(5000) });
    const b = connect();
    b.proc.stdin.end("set application_name = 'activation_b';\n" + competingStatement + "\n");
    for (let i = 0; i < 60; i++) {
      if (sql("select count(*) from pg_stat_activity where application_name='activation_b' and cardinality(pg_blocking_pids(pid))>0") === "1") {
        a.proc.stdin.end("commit;\n");
        return await Promise.all([a.result(), b.result()]);
      }
      await wait(60);
    }
    throw new Error("No overlapping claims observed");
  } finally {
    for (const proc of clients) if (!proc.stdin.writableEnded) proc.stdin.end("rollback;\n");
  }
}
