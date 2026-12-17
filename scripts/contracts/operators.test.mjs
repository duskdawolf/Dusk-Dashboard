import test from "node:test";
import assert from "node:assert/strict";
import { fixture } from "./offline.mjs";
const { getDashboardUser } = await import("@/lib/auth");

test("a session alone does not confer dashboard access", async () => {
  assert.equal(await getDashboardUser(), null);
  fixture.user = { id: "user", email: "user@example.invalid" };
  fixture.tables.profiles = [{ id: "another", role: "admin" }];
  assert.equal(await getDashboardUser(), null);
  fixture.tables.profiles.push({ id: "user", role: "viewer" });
  assert.equal(await getDashboardUser(), null);
  assert.deepEqual(fixture.writes, []);
});
test("an operator requires an authorized profile or explicit configured email", async () => {
  fixture.user = { id: "user", email: "user@example.invalid" };
  fixture.tables.profiles = [{ id: "user", role: "editor" }];
  assert.deepEqual(await getDashboardUser(), { ...fixture.user, role: "editor" });
  process.env.DUSK_ADMIN_EMAILS = "USER@EXAMPLE.INVALID";
  assert.deepEqual(await getDashboardUser(), { ...fixture.user, role: "admin" });
  assert.deepEqual(fixture.writes, []);
});
