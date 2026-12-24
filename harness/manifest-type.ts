export interface HarnessManifest {
  name: "pi" | "pig";
  displayName: string;
  harnessDir: ".pi" | ".pig";
  invoke: string;
  transport: "in-process" | "isolated-node-subprocess";
  hostShell?: { env: string[] };
  questionOptions: number;
  directiveMaxBytes: number;
  rulesRename?: string;
  hookActivation?: string;
}
