import type { HarnessManifest } from "../manifest-type.ts";

const manifest: HarnessManifest = {
  name: "pi",
  displayName: "Pi",
  harnessDir: ".pi",
  invoke: "/aidlc",
  transport: "in-process",
  hostShell: { env: ["PI_CODING_AGENT_DIR"] },
  questionOptions: 5,
  directiveMaxBytes: 28000,
};

export default manifest;
