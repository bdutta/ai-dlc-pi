import { GUARD_MEMBERS, type GuardId } from "./guards.ts";

export interface GuardGap {
  guard: GuardId;
  harness: "pi" | "pig" | "native-pi";
  reason: string;
  seam: string;
}

export const HOST_GUARD_CAPABILITIES = {
  pi: { toolCallHardBlock: true, seam: "tool_call" },
  pig: { toolCallHardBlock: true, seam: "tool_call (isolated subprocess)" },
  "native-pi": { toolCallHardBlock: null, seam: "manual verification required" },
} as const;

export const GUARD_GAPS: GuardGap[] = [
  {
    guard: "state-transition",
    harness: "native-pi",
    reason: "Local pi binary is symlinked to pig; native-pi in-process tool_call refusal requires manual check on a distinct pi host.",
    seam: "tool_call",
  },
];

export function registeredGuards(host: "pi" | "pig" = "pi") {
  const capable = HOST_GUARD_CAPABILITIES[host].toolCallHardBlock;
  if (!capable) return [];
  return GUARD_MEMBERS.filter((m) => {
    const omitted = GUARD_GAPS.some((g) => g.guard === m.id && g.harness === host);
    return !omitted && m.canHardBlock({ name: host });
  });
}

export const REGISTERED_GUARDS = registeredGuards("pi");

export function assertNoAdvisoryOnlyGuards(
  registered: Array<{ id?: GuardId; guard?: GuardId; hardBlock?: boolean; canHardBlock?: unknown; advisoryOnly?: boolean }>,
  gaps: readonly GuardGap[],
): void {
  for (const member of registered) {
    const id = member.id ?? member.guard;
    if (member.advisoryOnly === true || member.hardBlock === false) {
      throw new Error(`Advisory-only guard "${id}" cannot be registered; omit it and record a gap`);
    }
  }
  for (const member of GUARD_MEMBERS) {
    const isRegistered = registered.some((r) => (r.id ?? r.guard) === member.id);
    if (!isRegistered) {
      const gap = gaps.find((g) => g.guard === member.id);
      if (!gap || !gap.reason || !gap.seam) {
        throw new Error(`Guard "${member.id}" is neither registered nor documented in GUARD_GAPS`);
      }
    }
  }
}
