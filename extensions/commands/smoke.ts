export const EXTENSION_NAME = "aidlc";
export const UPSTREAM_VERSION = "2.12.0";

export interface SmokeResult {
  ok: boolean;
  output: string;
}

export function runSmokeCommand(args: string | string[] | undefined, harnessName: string): SmokeResult {
  const text = Array.isArray(args) ? args.join(" ") : String(args ?? "");
  const trimmed = text.trim();
  if (trimmed === "" || trimmed === "smoke" || trimmed === "--version" || trimmed === "version") {
    return { ok: true, output: `aidlc-smoke:${UPSTREAM_VERSION}:${harnessName}` };
  }
  return { ok: false, output: `Unknown aidlc smoke argument: ${trimmed}. Try /aidlc smoke or /aidlc --version.` };
}
