// Supply the server launch switch only for this site's production deployment.
// An explicit Vercel project setting (including "false") takes precedence.
const launchCoverage =
  process.env.VERCEL_ENV === "production" &&
  process.env.VERCEL_PROJECT_NAME === "dusk-dashboard" &&
  process.env.VERCEL_GIT_REPO_OWNER?.toLowerCase() === "duskdawolf" &&
  process.env.VERCEL_GIT_REPO_SLUG?.toLowerCase() === "dusk-dashboard" &&
  process.env.DONK_TOSS_PUBLIC_ENABLED === undefined;

export const config = launchCoverage ? { env: { DONK_TOSS_PUBLIC_ENABLED: "true" } } : {};
