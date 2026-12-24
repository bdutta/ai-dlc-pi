import type { HarnessManifest } from "../manifest-type.ts";

const manifest: HarnessManifest = {
  name: "pi",
  displayName: "Pi",
  harnessDir: ".pi",
  invoke: "/aidlc",
  transport: "in-process",
};

export default manifest;
