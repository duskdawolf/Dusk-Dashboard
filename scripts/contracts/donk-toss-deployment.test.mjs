import test from "node:test";
import assert from "node:assert/strict";

test("only the approved production deployment supplies coverage and explicit settings win", async () => {
  const production = {
    VERCEL_ENV: "production",
    VERCEL_PROJECT_NAME: "dusk-dashboard",
    VERCEL_GIT_REPO_OWNER: "duskdawolf",
    VERCEL_GIT_REPO_SLUG: "Dusk-Dashboard",
  };
  // Import the actual deployment config once per simulated build.
  const original = process.env;
  let build = 0;
  async function config(env) {
    try {
      process.env = { ...env };
      return (await import(`../../vercel.ts?build=${++build}`)).config;
    } finally {
      process.env = original;
    }
  }
  assert.deepEqual(await config(production), { env: { DONK_TOSS_PUBLIC_ENABLED: "true" } });
  for (const override of [
    { VERCEL_ENV: "preview" },
    { VERCEL_ENV: "development" },
    { VERCEL_PROJECT_NAME: "another-site" },
    { VERCEL_GIT_REPO_OWNER: "fork" },
    { VERCEL_GIT_REPO_SLUG: "another-repo" },
    { DONK_TOSS_PUBLIC_ENABLED: "false" },
    { DONK_TOSS_PUBLIC_ENABLED: "" },
    { DONK_TOSS_PUBLIC_ENABLED: "true" },
  ]) assert.deepEqual(await config({ ...production, ...override }), {});
  assert.deepEqual(await config({}), {});
});
