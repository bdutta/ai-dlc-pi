import { formatGateFindings, type SensorFindingResult } from "./sensors.ts";

export interface GateOption {
  label: string;
  [key: string]: unknown;
}

export interface GateState {
  applicable: boolean;
  stage: string | null;
  gate: boolean | "unresolved";
  options: GateOption[];
  findings: string;
  blocking: boolean;
  directiveKind?: string;
}

export function resolveGateState(opts: { directive: any; projectDir?: string; stageSlug?: string }): GateState {
  const d = opts.directive ?? {};
  const stage = opts.stageSlug ?? d.stage ?? null;
  const rawGate = d.gate;
  const gate: boolean | "unresolved" = rawGate === "unresolved" ? "unresolved" : rawGate === true;
  const options: GateOption[] = Array.isArray(d.choices)
    ? d.choices.map((choice: any) => typeof choice === "string" ? { label: choice } : { ...choice })
    : Array.isArray(d.options)
      ? d.options.map((choice: any) => typeof choice === "string" ? { label: choice } : { ...choice })
      : [];
  return {
    applicable: Boolean(gate),
    stage,
    gate,
    options,
    findings: "",
    blocking: gate === true || gate === "unresolved",
    directiveKind: d.kind,
  };
}

export function presentGate(opts: { directive: any; sensorResults?: readonly SensorFindingResult[]; stageSlug?: string }): GateState {
  const state = resolveGateState({ directive: opts.directive, stageSlug: opts.stageSlug });
  const findings = formatGateFindings(opts.sensorResults ?? []);
  return { ...state, findings, blocking: state.blocking || findings.length > 0 };
}

export function sensorGateFindings(sensorResults: readonly SensorFindingResult[]): string {
  return formatGateFindings(sensorResults);
}
