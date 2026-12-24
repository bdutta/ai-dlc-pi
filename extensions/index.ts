import { detectHarness } from "./adapters/host.ts";
import { runSmokeCommand, EXTENSION_NAME } from "./commands/smoke.ts";
import * as conductor from "./adapters/conductor.ts";
import * as workspace from "./adapters/workspace.ts";
import * as artifacts from "./adapters/artifacts.ts";
import * as state from "./adapters/state.ts";
import { createSessionAdapter } from "./adapters/session.ts";
import * as rules from "./adapters/rules.ts";
import * as sensors from "./adapters/sensors.ts";
import * as gates from "./adapters/gates.ts";
import * as guards from "./adapters/guards.ts";
import * as guardGaps from "./adapters/guard-gaps.ts";
import * as continuation from "./adapters/continuation.ts";
import * as humanTurn from "./adapters/human-turn.ts";
import * as approval from "./adapters/approval.ts";
import * as ruleDelivery from "./adapters/rule-delivery.ts";
import * as gatePatterns from "./adapters/gate-patterns.ts";
import * as executionModes from "./adapters/execution-modes.ts";
import * as dispatcher from "./adapters/dispatcher.ts";
import * as reviewerDispatch from "./adapters/reviewer-dispatch.ts";
import * as construction from "./adapters/construction.ts";
import * as swarm from "./adapters/swarm.ts";
import * as bootstrap from "./adapters/bootstrap.ts";
import * as questions from "./adapters/questions.ts";
import * as doctor from "./adapters/doctor.ts";
import * as config from "./adapters/config.ts";
import * as onboarding from "./commands/onboarding.ts";
import * as packaging from "./adapters/packaging.ts";
import * as status from "./adapters/status.ts";
import { runAidlcCommand, parseAidlcArgs } from "./commands/aidlc-command.ts";
import * as composer from "./adapters/composer.ts";
import * as skills from "./adapters/skills.ts";
import * as plugins from "./adapters/plugins.ts";
import * as team from "./adapters/team.ts";
import * as worktrees from "./adapters/worktrees.ts";

interface PiLikeHost {
  registerCommand?: (name: string, options: {
    description?: string;
    handler: (args: string | string[], ctx?: any) => Promise<string | void> | string | void;
  }) => void;
  registerTool?: (tool: Record<string, unknown>) => void;
  on?: (event: string, handler: (...args: any[]) => any) => void;
}

export default function aidlcExtension(pi: PiLikeHost, ctx?: { harness?: string; host?: string }) {
  const manifest = detectHarness(process.env, ctx);
  const emit = async (text: string, callCtx?: any): Promise<string> => {
    if (callCtx?.ui?.notify) callCtx.ui.notify(text, "info");
    return text;
  };

  pi.registerCommand?.(EXTENSION_NAME, {
    description: "AI-DLC workflow entry point",
    handler: async (args, callCtx) => {
      const projectDir = callCtx?.cwd ?? callCtx?.projectDir ?? process.cwd();
      const raw = Array.isArray(args) ? args : String(args ?? "");
      const text = Array.isArray(raw) ? raw.join(" ") : raw;
      if (text.trim() === "smoke") {
        return emit(runSmokeCommand("smoke", manifest.name).output, callCtx);
      }
      const result = await runAidlcCommand(text, { projectDir, harness: manifest.name, env: process.env });
      return emit(result.output, callCtx);
    },
  });

  pi.registerTool?.({
    name: "aidlc_smoke",
    description: "Report the AI-DLC extension version and detected harness",
    parameters: { type: "object", properties: {}, additionalProperties: false },
    execute: async () => ({
      output: runSmokeCommand("smoke", manifest.name).output,
      harness: manifest.name,
    }),
  });

  const session = createSessionAdapter();
  pi.on?.("tool_call", guards.createToolCallGuardHandler());
  pi.on?.("session_start", async (event?: any, callCtx?: any) => {
    const projectDir = callCtx?.cwd ?? callCtx?.projectDir ?? process.cwd();
    const sessionId = String(event?.sessionId ?? event?.session_id ?? callCtx?.sessionId ?? "session");
    const ctxResult = session.onSessionStart({ projectDir, sessionId });
    const summary = status.progressSummary(projectDir);
    status.pushStatusToHost(callCtx, summary);
    return ctxResult;
  });
  pi.on?.("session_before_compact", async (event?: any, callCtx?: any) => {
    const projectDir = callCtx?.cwd ?? callCtx?.projectDir ?? process.cwd();
    const sessionId = String(event?.sessionId ?? event?.session_id ?? callCtx?.sessionId ?? "session");
    return session.onCompaction({ projectDir, sessionId });
  });
  pi.on?.("before_agent_start", async (event?: any, callCtx?: any) => {
    const projectDir = callCtx?.cwd ?? callCtx?.projectDir ?? process.cwd();
    if (!event?.prompt && !event?.userPrompt && !event?.text) return;
    return humanTurn.recordHumanTurn(projectDir, event);
  });
  pi.on?.("session_shutdown", async (event?: any, callCtx?: any) => {
    const projectDir = callCtx?.cwd ?? callCtx?.projectDir ?? process.cwd();
    const sessionId = String(event?.sessionId ?? event?.session_id ?? callCtx?.sessionId ?? "session");
    session.onSessionShutdown({ projectDir, sessionId, reason: event?.reason });
  });

  return {
    name: EXTENSION_NAME,
    harness: manifest.name,
    manifest,
    conductor: {
      runEngine: conductor.runEngine,
      nextDirective: conductor.nextDirective,
      reportDirective: conductor.reportDirective,
      runConductorStep: conductor.runConductorStep,
      parseDirectiveJson: conductor.parseDirectiveJson,
    },
    workspace: {
      workspaceRoot: workspace.workspaceRoot,
      workspacePaths: workspace.workspacePaths,
      ensureWorkspaceTree: workspace.ensureWorkspaceTree,
      readActiveSpace: workspace.readActiveSpace,
      readActiveIntent: workspace.readActiveIntent,
      resolveRecordRoot: workspace.resolveRecordRoot,
    },
    artifacts: {
      artifactStageDir: artifacts.artifactStageDir,
      writeArtifact: artifacts.writeArtifact,
      readArtifact: artifacts.readArtifact,
      listArtifacts: artifacts.listArtifacts,
      validateRequiredSections: artifacts.validateRequiredSections,
      validateArtifact: artifacts.validateArtifact,
      requiredArtifactsForStage: artifacts.requiredArtifactsForStage,
      stageArtifactPath: artifacts.stageArtifactPath,
    },
    state: {
      parseState: state.parseState,
      deriveStateFromDisk: state.deriveStateFromDisk,
      readAuditShards: state.readAuditShards,
      appendAuditRow: state.appendAuditRow,
      mutateStateAuditFirst: state.mutateStateAuditFirst,
    },
    session: createSessionAdapter(),
    rules: {
      resolveRulesForStage: rules.resolveRulesForStage,
      listKnowledgeLayers: rules.listKnowledgeLayers,
      resolveKnowledgeForAgent: rules.resolveKnowledgeForAgent,
      buildStageRuleContext: rules.buildStageRuleContext,
      recordRulesDelivered: rules.recordRulesDelivered,
      rulesHeldForSession: rules.rulesHeldForSession,
    },
    sensors: {
      listSensors: sensors.listSensors,
      resolveSensorsForStage: sensors.resolveSensorsForStageId,
      sensorsEnabledForIntent: sensors.sensorsEnabledForIntent,
      runStageSensors: sensors.runStageSensors,
      formatGateFindings: sensors.formatGateFindings,
    },
    gates: {
      resolveGateState: gates.resolveGateState,
      presentGate: gates.presentGate,
      sensorGateFindings: gates.sensorGateFindings,
    },
    guards: {
      evaluateToolCallGuard: guards.evaluateToolCallGuard,
      createToolCallGuardHandler: guards.createToolCallGuardHandler,
      REGISTERED_GUARDS: guardGaps.REGISTERED_GUARDS,
      GUARD_GAPS: guardGaps.GUARD_GAPS,
    },
    continuation: {
      carveOutReason: continuation.carveOutReason,
      recursionCapFor: continuation.recursionCapFor,
      mapSettledToStopInput: continuation.mapSettledToStopInput,
      evaluateContinuation: continuation.evaluateContinuation,
      createSettledRunHandler: continuation.createSettledRunHandler,
    },
    humanTurn: {
      classifyPromptEvent: humanTurn.classifyPromptEvent,
      recordHumanTurn: humanTurn.recordHumanTurn,
    },
    approval: {
      validateApproval: approval.validateApproval,
      requireRecordedApproval: approval.requireRecordedApproval,
      messageFingerprint: approval.messageFingerprint,
    },
    ruleDelivery: {
      prepareStageContext: ruleDelivery.prepareStageContext,
      prepareDelegatedBrief: ruleDelivery.prepareDelegatedBrief,
      rulesHeldForStage: ruleDelivery.rulesHeldForStage,
      ensureRulesBeforeStage: ruleDelivery.ensureRulesBeforeStage,
    },
    gatePatterns: {
      classifyGatePattern: gatePatterns.classifyGatePattern,
      expectedGateChoices: gatePatterns.expectedGateChoices,
      validateGatePattern: gatePatterns.validateGatePattern,
      gateTransitionForChoice: gatePatterns.gateTransitionForChoice,
    },
    executionModes: {
      classifyDirectiveMode: executionModes.classifyDirectiveMode,
      buildInlineContext: executionModes.buildInlineContext,
      routeExecutionMode: executionModes.routeExecutionMode,
    },
    dispatcher: {
      resolveDepthBudget: dispatcher.resolveDepthBudget,
      synthesizeBrief: dispatcher.synthesizeBrief,
      assertDelegatedRulesPresent: dispatcher.assertDelegatedRulesPresent,
      createChildSessionDispatcher: dispatcher.createChildSessionDispatcher,
    },
    reviewerDispatch: {
      buildReviewerDispatchRecord: reviewerDispatch.buildReviewerDispatchRecord,
      assertReviewerIsolation: reviewerDispatch.assertReviewerIsolation,
      createReviewerDispatcher: reviewerDispatch.createReviewerDispatcher,
    },
    swarm: {
      parseUnitDagFromDocument: swarm.parseUnitDagFromDocument,
      computeReadyBatches: swarm.computeReadyBatches,
      resolveSwarmBatchCheckpoint: swarm.resolveSwarmBatchCheckpoint,
      approveSwarmBatchCheckpoint: swarm.approveSwarmBatchCheckpoint,
      rejectSwarmBatchCheckpoint: swarm.rejectSwarmBatchCheckpoint,
      runSwarmBatches: swarm.runSwarmBatches,
    },
    construction: {
      parseConstructionSettings: construction.parseConstructionSettings,
      orderConstructionUnits: construction.orderConstructionUnits,
      classifyWalkingSkeletonStance: construction.classifyWalkingSkeletonStance,
      resolveWalkingSkeletonGate: construction.resolveWalkingSkeletonGate,
      createUnitApproval: construction.createUnitApproval,
      verifyUnitApproval: construction.verifyUnitApproval,
      requireUnitPlanApproval: construction.requireUnitPlanApproval,
      checkpointPolicyEnabledForState: construction.checkpointPolicyEnabledForState,
      resolveCheckpoint: construction.resolveCheckpoint,
      verifyCheckpointArtifacts: construction.verifyCheckpointArtifacts,
      evaluateCheckpointOutcome: construction.evaluateCheckpointOutcome,
      formatHaltAndAsk: construction.formatHaltAndAsk,
    },
    bootstrap: { initProject: bootstrap.initProject, writeManagedBlock: bootstrap.writeManagedBlock, MANAGED_MARKERS: bootstrap.MANAGED_MARKERS },
    questions: { limitsForHarness: questions.limitsForHarness, normalizeQuestion: questions.normalizeQuestion, renderStructuredQuestion: questions.renderStructuredQuestion, renderNumberedFallback: questions.renderNumberedFallback, validateQuestion: questions.validateQuestion },
    command: { parseAidlcArgs, runAidlcCommand },
    doctor: { runDoctor: doctor.runDoctor, formatDoctorReport: doctor.formatDoctorReport },
    config: { getConfig: config.getConfig, setConfig: config.setConfig, listConfig: config.listConfig, configDiagnostics: config.configDiagnostics },
    onboarding: { onboardingGuidance: onboarding.onboardingGuidance },
    packaging: { packageInventory: packaging.packageInventory, validatePackage: packaging.validatePackage, trustGuidance: packaging.trustGuidance },
    status: { progressSummary: status.progressSummary, formatStatusLine: status.formatStatusLine, pushStatusToHost: status.pushStatusToHost, statusWidgetLines: status.statusWidgetLines },
    composer: { proposePlan: composer.proposePlan, formatComposerAsk: composer.formatComposerAsk, confirmComposerProposal: composer.confirmComposerProposal, applyConfirmedProposal: composer.applyConfirmedProposal },
    skills: { AUXILIARY_SKILL_IDS: skills.AUXILIARY_SKILL_IDS, listAuxiliarySkills: skills.listAuxiliarySkills, getAuxiliarySkill: skills.getAuxiliarySkill, validateAuxiliarySkills: skills.validateAuxiliarySkills },
    plugins: { PLUGIN_CONTRIBUTIONS: plugins.PLUGIN_CONTRIBUTIONS, discoverPlugins: plugins.discoverPlugins, validatePlugin: plugins.validatePlugin, createPluginTemplate: plugins.createPluginTemplate, projectPluginForHarness: plugins.projectPluginForHarness, applyPluginProjection: plugins.applyPluginProjection },
    team: { claimRefs: team.claimRefs, planRefs: team.planRefs, resolveHomeLocation: team.resolveHomeLocation, claimsOnBranchesFor: team.claimsOnBranchesFor, unitLikelyReposFor: team.unitLikelyReposFor, unitDependenciesFrom: team.unitDependenciesFrom, createClaimReceipt: team.createClaimReceipt, releaseClaim: team.releaseClaim, listClaims: team.listClaims, homeClaimGuidance: team.homeClaimGuidance, multiRepoPipelinePlan: team.multiRepoPipelinePlan },
    worktrees: { worktreePathFor: worktrees.worktreePathFor, assertWorktreeSafety: worktrees.assertWorktreeSafety, createUnitWorktree: worktrees.createUnitWorktree, removeUnitWorktree: worktrees.removeUnitWorktree, stagedLandingClashCheck: worktrees.stagedLandingClashCheck, pipelineWorktreePlan: worktrees.pipelineWorktreePlan },
  };
}
