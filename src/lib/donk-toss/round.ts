import { z } from "zod";
import type { Player, StageRules } from "./rules";

const miss = z.strictObject({ kind: z.literal("miss"), reason: z.string().trim().min(1).max(500).optional() });
const landing = z.strictObject({
  kind: z.enum(["feet", "snout"]),
  hex: z.boolean().optional(),
  style: z.boolean().optional(),
});
const ordinary = z.union([miss, landing]);
type Ordinary = z.infer<typeof ordinary>;

export const observation = z.union([
  ordinary,
  z.strictObject({ kind: z.literal("immaculate") }),
  z.strictObject({ kind: z.literal("sitting") }),
  z.strictObject({ kind: z.literal("leaner"), landing }),
  z.strictObject({ kind: z.literal("leaner_defense") }),
  z.strictObject({
    kind: z.literal("knock_out"),
    landing: ordinary,
    // The displaced Donk cannot gain a new style bonus or become a special win.
    firstFinal: z.union([miss, landing.omit({ style: true })]).optional(),
  }),
]);
export type Observation = z.infer<typeof observation>;
export type Points = Readonly<Record<Player, number>>;
export type Result = {
  winner: Player;
  method: "target" | "skunk" | "time" | "overtime" | "immaculate" | "sitting";
};
export type Turn =
  | { kind: "first_throw"; player: Player }
  | { kind: "second_throw"; player: Player; first: Ordinary }
  | { kind: "farewell_pending"; player: Player; attacker: Player; mat: "occupied" | "clear" };

type Round = { round: number; opener: Player; score: Points };
export type Playing = Round & {
  phase: "regulation" | "overtime";
  turn: Turn;
  result: null;
};
export type Position = Playing | (Round & { phase: "complete"; turn: null; result: Result });

export type TossEffect =
  | { kind: "provisional"; value: number }
  | { kind: "farewell_pending"; mat: "occupied" | "clear" }
  | { kind: "defended" | "immaculate" | "sitting" }
  | {
      kind: "round";
      original: Points;
      adjusted: Points;
      scorer: Player | null;
      award: number;
    };

const other = (p: Player): Player => p === "A" ? "B" : "A";

/** The caller can display the same contextual choices the reducer enforces. */
export function permittedOutcomes(turn: Turn | null): readonly Observation["kind"][] {
  if (!turn) return [];
  const options: Observation["kind"][] = ["miss", "feet", "snout", "immaculate", "sitting"];
  if (turn.kind === "second_throw") {
    if (turn.first.kind !== "miss") options.push("leaner");
    options.push("knock_out");
  }
  if (turn.kind === "farewell_pending" && turn.mat === "occupied") options.push("leaner_defense");
  return options;
}

function value(toss: Ordinary): number {
  if (toss.kind === "miss") return 0;
  return (toss.kind === "feet" ? 2 : 3) * (toss.hex ? 2 : 1) + (toss.style ? 1 : 0);
}

export function firstRound(opener: Player): Playing {
  return {
    phase: "regulation", round: 1, opener, score: { A: 0, B: 0 },
    turn: { kind: "first_throw", player: opener }, result: null,
  };
}

function win(round: Round, winner: Player, method: Result["method"]): Position {
  return { ...round, phase: "complete", turn: null, result: { winner, method } };
}

export function expireAtBoundary(state: Playing): Position {
  const { A, B } = state.score;
  if (A !== B) return win(state, A > B ? "A" : "B", "time");
  return { ...state, phase: "overtime" };
}

// No provisional value ever enters score. This also handles a defended Farewell.
function closeRound(state: Playing, rules: StageRules, expired: boolean, scorer: Player | null, award: number): Position {
  const { score } = state;
  const nextScore = scorer ? { ...score, [scorer]: score[scorer] + award } : score;
  const resolved = { ...state, score: nextScore };
  if (scorer) {
    const total = nextScore[scorer];
    const opponent = nextScore[other(scorer)];
    if (opponent === 0 && total >= rules.skunk) return win(resolved, scorer, "skunk");
    if (state.phase === "overtime") return win(resolved, scorer, "overtime");
    if (total >= rules.target && total - opponent >= rules.margin) return win(resolved, scorer, "target");
  }
  const boundary = expired ? expireAtBoundary(resolved) : resolved;
  if (boundary.phase === "complete") return boundary;
  const opener = scorer ?? state.opener;
  return { ...boundary, round: state.round + 1, opener, turn: { kind: "first_throw", player: opener } };
}

function cancel(first: Ordinary, second: Observation, opener: Player): Extract<TossEffect, { kind: "round" }> {
  const p = value(first);
  const q = value("landing" in second ? second.landing : asOrdinary(second));
  let left = p;
  let right = q;
  if (second.kind === "leaner") {
    left = 0;
    right = q + p;
  }
  if (second.kind === "knock_out" && q > 0) {
    const final = second.firstFinal;
    if (!final) throw new Error("Successful Knock-Out requires the first Donk's final position");
    left = final.kind === "miss" ? 0 : value({ ...final, style: first.kind !== "miss" && first.style });
  }
  const pair = (a: number, b: number): Points => opener === "A" ? { A: a, B: b } : { A: b, B: a };
  return {
    kind: "round", original: pair(p, q), adjusted: pair(left, right),
    scorer: left === right ? null : left > right ? opener : other(opener),
    award: Math.abs(left - right),
  };
}

function asOrdinary(toss: Observation): Ordinary {
  if (toss.kind === "feet" || toss.kind === "snout" || toss.kind === "miss") return toss;
  throw new Error("Invalid observation for this turn");
}

export function resolveToss(state: Playing, rules: StageRules, toss: Observation, expired: boolean):
  { position: Position; effect: TossEffect } {
  const { turn } = state;
  const { player } = turn;
  if (!permittedOutcomes(turn).includes(toss.kind)) {
    throw new Error(turn.kind === "farewell_pending" ? "Invalid Farewell interaction" : "Invalid turn interaction");
  }
  if (toss.kind === "sitting") {
    return { position: win(state, player, "sitting"), effect: { kind: "sitting" } };
  }
  if (turn.kind === "farewell_pending") {
    if (toss.kind === "immaculate" || toss.kind === "leaner_defense") {
      return { position: closeRound(state, rules, expired, null, 0), effect: { kind: "defended" } };
    }
    return { position: win(state, turn.attacker, "immaculate"), effect: { kind: "immaculate" } };
  }
  if (toss.kind === "immaculate") {
    const mat = turn.kind === "first_throw" ? "occupied" : "clear";
    return {
      position: { ...state, turn: { kind: "farewell_pending", attacker: player, player: other(player), mat } },
      effect: { kind: "farewell_pending", mat },
    };
  }
  if (turn.kind === "first_throw") {
    const first = asOrdinary(toss);
    return {
      position: { ...state, turn: { kind: "second_throw", player: other(player), first } },
      effect: { kind: "provisional", value: value(first) },
    };
  }
  const effect = cancel(turn.first, toss, state.opener);
  return { position: closeRound(state, rules, expired, effect.scorer, effect.award), effect };
}
