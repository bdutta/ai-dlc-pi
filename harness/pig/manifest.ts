import type { HarnessManifest } from "../manifest-type.ts";

const manifest: HarnessManifest = {
  name: "pig",
  displayName: "PiG",
  harnessDir: ".pig",
  invoke: "/aidlc",
  transport: "isolated-node-subprocess",
  hostShell: { env: ["PIG_CODING_AGENT_DIR", "PIG_EXT_SOCKET"] },
  questionOptions: 5,
  directiveMaxBytes: 28000,
};

export default manifest;
