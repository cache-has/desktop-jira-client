// The team's Jira workflow, encoded for timeline derivation.
//
// Confirmed workflow (left → right):
//   Backlog → To Do → In Design → In Progress → Blocked → In Code Review
//   → Deployment Ready → Deployed to Dev
//
// "Blocked" is treated as an overlay state, not a sequential phase. Statuses
// are matched by name here; the derivation also falls back to status *category*
// where the changelog exposes it, so renames degrade gracefully.

export interface PhaseDef {
  key: string;
  /** Jira status name that maps to this lifecycle phase. */
  status: string;
  label: string;
  /** Bar segment colour. */
  color: string;
}

export interface WorkflowConfig {
  /** Statuses that mean "not started yet" — never drawn as work. */
  preWork: string[];
  /** First working status; entering it marks the canonical start. */
  startGate: string;
  /** Terminal status; entering it marks the actual finish. */
  doneGate: string;
  /** Overlay state — extracted as blocked intervals, excluded from phases. */
  blockedStatus: string;
  /** Ordered working phases that form a task's segmented bar. */
  phases: PhaseDef[];
}

export const WORKFLOW: WorkflowConfig = {
  preWork: ["Backlog", "To Do"],
  startGate: "In Design",
  doneGate: "Deployed to Dev",
  blockedStatus: "Blocked",
  phases: [
    { key: "design", status: "In Design", label: "Design", color: "#8777d9" },
    { key: "progress", status: "In Progress", label: "In Progress", color: "#2684ff" },
    { key: "review", status: "In Code Review", label: "Code Review", color: "#00b8d9" },
    { key: "deployReady", status: "Deployment Ready", label: "Deploy Ready", color: "#36b37e" },
  ],
};

/** Colour for a working interval whose status isn't a known phase (e.g. renamed). */
export const UNKNOWN_PHASE_COLOR = "#97a0af";

/** Hatch colour for blocked overlays. */
export const BLOCKED_COLOR = "#de350b";

/** Lookup of status name → phase def for quick segment classification. */
export const PHASE_BY_STATUS: Record<string, PhaseDef> = Object.fromEntries(
  WORKFLOW.phases.map((p) => [p.status, p]),
);

/** Legend entries in display order (phases + blocked). */
export const LEGEND: { label: string; color: string; hatched?: boolean }[] = [
  ...WORKFLOW.phases.map((p) => ({ label: p.label, color: p.color })),
  { label: "Blocked", color: BLOCKED_COLOR, hatched: true },
];
