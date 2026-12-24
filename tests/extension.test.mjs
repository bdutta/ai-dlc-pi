import test from "node:test";
import assert from "node:assert/strict";
import aidlcExtension from "../extensions/index.ts";
import { runSmokeCommand } from "../extensions/commands/smoke.ts";

function fakeHost() {
  const commands = new Map();
  const tools = [];
  const handlers = new Map();
  const pi = {
    registerCommand(name, options) { commands.set(name, options); },
    registerTool(tool) { tools.push(tool); },
    on(event, handler) {
      if (!handlers.has(event)) handlers.set(event, []);
      handlers.get(event).push(handler);
    },
  };
  return { pi, commands, tools, handlers };
}

test("factory registers aidlc command, smoke tool, and session hook", () => {
  const host = fakeHost();
  const info = aidlcExtension(host.pi, { harness: "pig" });
  assert.equal(info.harness, "pig");
  assert.ok(host.commands.has("aidlc"));
  assert.equal(host.tools.length, 1);
  assert.equal(host.tools[0].name, "aidlc_smoke");
  assert.ok(host.handlers.get("session_start")?.length === 1);
});

test("smoke command returns version and harness output", async () => {
  const host = fakeHost();
  aidlcExtension(host.pi, { harness: "pi" });
  const cmd = host.commands.get("aidlc");
  const notified = [];
  const out = await cmd.handler("smoke", { ui: { notify: (m) => notified.push(m) } });
  assert.match(out, /^aidlc-smoke:2\.12\.0:pi$/);
  assert.deepEqual(notified, [out]);
  assert.match(runSmokeCommand("--version", "pig").output, /^aidlc-smoke:2\.12\.0:pig$/);
  assert.equal(runSmokeCommand("bogus", "pi").ok, false);
});
