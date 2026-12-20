// Server-side launch switch. Every R1 and per-draw eligibility check still applies.
export const publicTournamentsEnabled = () => process.env.DONK_TOSS_PUBLIC_ENABLED === "true";
