import { nextDirective } from "./conductor.ts";
import { appendAuditRow, deriveStateFromDisk, readAuditShards, type DiskState } from "./state.ts";
import { workspacePaths } from "./workspace.ts";

export interface SessionAdapterOptions {
  space?: string;
  intent?: string;
  env?: Record<string, string | undefined>;
}

export interface SessionContext {
  projectDir: string;
  sessionId: string;
  state: DiskState;
  hasActiveWork: boolean;
}

export function createSessionAdapter(base: SessionAdapterOptions = {}) {
  const resolveOpts = (opts: SessionAdapterOptions) => ({
    space: opts.space ?? base.space,
    intent: opts.intent ?? base.intent,
  });

  function onSessionStart(opts: SessionAdapterOptions & { projectDir: string; sessionId: string }): SessionContext {
    const state = deriveStateFromDisk(opts.projectDir, resolveOpts(opts));
    return {
      projectDir: opts.projectDir,
      sessionId: opts.sessionId,
      state,
      hasActiveWork: Boolean(state.exists && state.parsed?.activeStage),
    };
  }

  function onCompaction(opts: SessionAdapterOptions & { projectDir: string; sessionId: string }): SessionContext {
    const context = onSessionStart(opts);
    const state = context.state;
    const currentStage = state.parsed?.activeStage ?? "";
    const validity = state.exists && state.raw?.includes("## Stage Progress") ? "valid" : "invalid";
    const already = readAuditShards(opts.projectDir, resolveOpts(opts)).some((row) =>
      row.event === "SESSION_COMPACTED" && row.block.includes(`**Session**: ${opts.sessionId}`));
    if (!already && state.exists) {
      appendAuditRow(opts.projectDir, {
        event: "SESSION_COMPACTED",
        fields: {
          "Current Stage": currentStage,
          "State Validity": validity,
          "Session": opts.sessionId,
        },
        intent: resolveOpts(opts).intent,
        space: resolveOpts(opts).space,
      });
    }
    return onSessionStart(opts);
  }

  function onSessionShutdown(opts: SessionAdapterOptions & { projectDir: string; sessionId: string; reason?: string }): void {
    try {
      const state = deriveStateFromDisk(opts.projectDir, resolveOpts(opts));
      if (!state.exists) return;
      appendAuditRow(opts.projectDir, {
        event: "SESSION_ENDED",
        fields: { Reason: opts.reason ?? "shutdown", ...(opts.sessionId ? { Session: opts.sessionId } : {}) },
        intent: resolveOpts(opts).intent,
        space: resolveOpts(opts).space,
      });
    } catch {
      // Shutdown observability is best-effort.
    }
  }

  function routeForSession(opts: SessionAdapterOptions & { projectDir: string; sessionId?: string }) {
    const state = deriveStateFromDisk(opts.projectDir, resolveOpts(opts));
    const directive = nextDirective({ projectDir: opts.projectDir, env: opts.env });
    return { state, directive: directive.directive, raw: directive.raw };
  }

  return { onSessionStart, onCompaction, onSessionShutdown, routeForSession };
}
