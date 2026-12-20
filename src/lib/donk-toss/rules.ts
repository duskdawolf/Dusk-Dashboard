import { createHash } from "node:crypto";
import { z } from "zod";

export const RULES_VERSION = "1.2" as const;
export const player = z.enum(["A", "B"]);
export type Player = z.infer<typeof player>;
export const identifier = z.string().trim().min(1).max(200);
export const stage = z.enum(["preliminary", "final"]);

const stageRules = z.strictObject({
  target: z.int().positive(),
  margin: z.int().positive(),
  skunk: z.int().positive(),
  clockMs: z.int().positive().nullable(),
});
export type StageRules = Readonly<z.infer<typeof stageRules>>;

const stages = z.strictObject({ preliminary: stageRules, final: stageRules });
const overrides = z.strictObject({
  preliminary: stageRules.partial().optional(),
  final: stageRules.partial().optional(),
});
const defaults = {
  preliminary: { target: 11, margin: 2, skunk: 7, clockMs: 300_000 },
  final: { target: 15, margin: 2, skunk: 7, clockMs: null },
};

// Only freeze values we have parsed or constructed ourselves.
export function freeze<T>(value: T): T {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    for (const child of Object.values(value)) freeze(child);
    Object.freeze(value);
  }
  return value;
}

function digest(config: z.infer<typeof stages>) {
  // Explicit field order makes the pin independent of the caller's JSON key order.
  const fields = (s: StageRules) => [s.target, s.margin, s.skunk, s.clockMs];
  const manifest = ["donk-toss", RULES_VERSION, fields(config.preliminary), fields(config.final)];
  return createHash("sha256").update(JSON.stringify(manifest)).digest("hex");
}

export const sessionRules = z.strictObject({
  sessionId: identifier,
  version: z.literal(RULES_VERSION),
  stages,
  hash: z.string(),
}).refine(pin => pin.hash === digest(pin.stages), "Rules hash mismatch");

export type SessionRules = Readonly<{
  sessionId: string;
  version: typeof RULES_VERSION;
  stages: Readonly<Record<z.infer<typeof stage>, StageRules>>;
  hash: string;
}>;

/** Called for trusted, approved stage configuration before play. No session writes. */
export function pinSessionRules(sessionId: string, settings: z.input<typeof overrides> = {}): SessionRules {
  const input = overrides.parse(settings);
  const config = stages.parse({
    preliminary: { ...defaults.preliminary, ...input.preliminary },
    final: { ...defaults.final, ...input.final },
  });
  return freeze({
    sessionId: identifier.parse(sessionId), version: RULES_VERSION,
    stages: config, hash: digest(config),
  });
}
