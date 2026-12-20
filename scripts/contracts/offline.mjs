import { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { registerHooks, syncBuiltinESMExports } from "node:module";
import net from "node:net";
import tls from "node:tls";
import dns from "node:dns/promises";

// Installed before dynamic imports in an isolated Node test process.
let attempts = 0;
function deny() {
  attempts++;
  throw new Error("Contract tests may not use the network");
}
globalThis.fetch = net.Socket.prototype.connect = tls.connect = dns.lookup = deny;
syncBuiltinESMExports();
afterEach(() => assert.equal(attempts, 0, "outbound attempts"));

export const fixture = { tables: {}, reads: [], writes: [], user: null, client: null };
beforeEach(() => {
  Object.assign(fixture, { tables: {}, reads: [], writes: [], user: null, client: null });
  process.env.DUSK_ADMIN_EMAILS = "";
  process.env.NEXT_PUBLIC_SITE_URL = "https://example.invalid";
  process.env.DUSK_HOME_TIMEZONE = "America/New_York";
});

// Minimal PostgREST double. Unspecified relations and operations fail.
export const db = {
  from(table) {
    const rows = fixture.tables[table];
    assert.ok(Array.isArray(rows), "Unexpected table " + table);
    const filters = [];
    let patch;
    function run(single = false) {
      const matches = rows.filter(row => filters.every(fn => fn(row)));
      if (patch) {
        for (const row of matches) {
          fixture.writes.push({ table, id: row.id, patch });
          Object.assign(row, patch);
        }
      } else fixture.reads.push(table);
      if (single && matches.length > 1) throw new Error("Ambiguous row");
      return { data: structuredClone(single ? matches[0] ?? null : matches), error: null };
    }
    return {
      select() { return this; },
      update(values) { patch = values; return this; },
      eq(field, value) { filters.push(row => row[field] === value); return this; },
      neq(field, value) { filters.push(row => row[field] !== value); return this; },
      in(field, values) { filters.push(row => values.includes(row[field])); return this; },
      order() { return this; },
      maybeSingle() { return run(true); },
      single() {
        const result = run(true);
        return result.data ? result : { data: null, error: new Error("Missing row") };
      },
      then(resolve) { resolve(run()); },
    };
  },
};

globalThis.contractDb = db;
globalThis.contractClient = () => fixture.client;
globalThis.contractUser = () => ({ data: { user: fixture.user } });
const mocks = {
  "next/navigation": "export function redirect(){throw new Error('Unexpected redirect')}",
  "next/server": "export const NextResponse = Response, NextRequest = Request",
  "@/lib/supabase/server": `
    export const createAdminSupabaseClient = () => globalThis.contractDb;
    export const createUserSupabaseClient = () => globalThis.contractClient() ?? ({auth:{getUser:globalThis.contractUser}});
    export const supabaseAdminConfigured = () => true, supabasePublicConfigured = () => true;
  `,
  "@/lib/alpha7/supabase-admin": "export const createAlpha7SupabaseAdmin = () => globalThis.contractDb",
};
const root = new URL("../../src/", import.meta.url);
registerHooks({
  resolve(name, context, next) {
    if (name === "./supabase-admin" && context.parentURL.includes("/lib/alpha7/"))
      name = "@/lib/alpha7/supabase-admin";
    if (Object.hasOwn(mocks, name))
      return { shortCircuit: true, url: "data:text/javascript," + encodeURIComponent(mocks[name]) };
    if (name.startsWith("@/")) return next(new URL(name.slice(2) + ".ts", root).href, context);
    if (name.startsWith(".") && context.parentURL?.startsWith(root.href) && !name.endsWith(".ts"))
      return next(name + ".ts", context);
    return next(name, context);
  },
});
