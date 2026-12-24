import piManifest from "../../harness/pi/manifest.ts";
import pigManifest from "../../harness/pig/manifest.ts";
import type { HarnessManifest } from "../../harness/manifest-type.ts";

export function detectHarness(env: Record<string, string | undefined> = process.env, ctx?: { harness?: string; host?: string }): HarnessManifest {
  const explicit = ctx?.harness ?? ctx?.host ?? env.AIDLC_HARNESS_NAME;
  const normalized = explicit?.toLowerCase();
  if (normalized === "pig") return pigManifest;
  if (normalized === "pi") return piManifest;
  if (env.PIG_CODING_AGENT_DIR || env.PIG_EXT_SOCKET || env.PIG_HOME) return pigManifest;
  if (env.PI_CODING_AGENT_DIR || env.PI_HOME) return piManifest;
  // A host context without a name: PiG's ctx exposes a pig-specific transport in
  // subprocess mode; otherwise default to the neutral Pi-compatible surface.
  return piManifest;
}

export function getHarnessManifest(name: "pi" | "pig"): HarnessManifest {
  return name === "pig" ? pigManifest : piManifest;
}
