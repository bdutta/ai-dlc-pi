import type { HarnessManifest } from "../manifest-type.ts";

const manifest: HarnessManifest = {
  name: "pig",
  displayName: "PiG",
  harnessDir: ".pig",
  invoke: "/aidlc",
  transport: "isolated-node-subprocess",
};

export default manifest;
