import { existsSync } from "node:fs";
import { join } from "node:path";
import { getConfig } from "../adapters/config.ts";

export function onboardingGuidance(opts: { projectDir: string; harness: "pi" | "pig" }) {
  const initialized = existsSync(join(opts.projectDir, "aidlc"));
  const config = getConfig({ projectDir: opts.projectDir }).config as Record<string, unknown>;
  const configured = Object.keys(config).length > 0;
  const trusted = opts.harness === "pig" ? false : true;
  const nextCommands: string[] = [];
  if (!initialized) nextCommands.push(`node bin/aidlc init --project-dir ${opts.projectDir} --harness ${opts.harness}`);
  if (opts.harness === "pig" && !trusted) nextCommands.push("pig install ./ --approve (or /trust in PiG) before project-local resources load");
  if (!configured) nextCommands.push("/aidlc --doctor");
  nextCommands.push(inArray("/aidlc --doctor"));
  return {
    initialized, trusted, configured, nextCommands,
    modelPolicyNote: opts.harness === "pig" ? "PiG uses session model/effort; recorded policy applies to other harnesses." : "Pi uses session model/effort; recorded policy applies per agent/frontmatter.",
    trustNote: opts.harness === "pig" ? "PiG project resources load only in a trusted project (~/.pig/agent/trust.json; --approve for print mode)." : "Pi project resources follow project trust behavior; document local pi symlink caveat.",
  };
}
function inArray(s: string) { return s; }
