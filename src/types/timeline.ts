// Local planning metadata layered on top of Jira issues, plus the derived
// schedule shapes produced from an issue's changelog.
//
// Hierarchy: Project → Stage → Activity. A Project is a local named plan; the
// screen stacks multiple projects as swimlanes. The work itself (summary,
// status, history) always comes from Jira — only this structure and the planning
// fields persist to timeline.json.

/** A local named plan — the top-level swimlane on the timeline. */
export interface Project {
  id: string;
  name: string;
  color: string;
  order: number;
  /** Collapsed → only the project's roll-up bar shows, not its stages/activities. */
  collapsed?: boolean;
}

/** A phase grouping within a project. */
export interface Stage {
  id: string;
  projectId: string;
  name: string;
  color: string;
  order: number;
}

/**
 * One bar on the timeline. An activity is a **placeholder** until it's linked to
 * a Jira issue: placeholders show only a planned (ghost) bar; once `issueKey` is
 * set, the row also gains the changelog-derived actual bar. This lets you lay out
 * a new project before any tickets exist, then attach tickets as they're created.
 */
export interface Activity {
  id: string;
  projectId: string;
  /** Stage row-group within the project. Unset → unplaced (won't render). */
  stageId?: string;
  /** Display label. For linked activities, defaults to the issue summary but stays editable. */
  name: string;
  /** Linked Jira issue key. Unset → placeholder. */
  issueKey?: string;
  /** Manual planned start (ISO yyyy-mm-dd). Falls back to the derived start when linked. */
  plannedStartDate?: string;
  /** Planned duration in days (drives the planned/ghost bar). */
  plannedDurationDays?: number;
}

// --- Derived (computed from the Jira changelog, never persisted) -------------

/** A contiguous stretch the issue spent in one working status. */
export interface PhaseSegment {
  phaseKey: string;
  label: string;
  color: string;
  start: number; // epoch ms
  end: number; // epoch ms
}

/** A stretch the issue spent in the Blocked state. */
export interface BlockedInterval {
  start: number; // epoch ms
  end: number; // epoch ms
}

/** Everything the Gantt needs about one issue's actual timeline. */
export interface DerivedSchedule {
  /** Canonical start (entered the start gate). null if never started. */
  start: number | null;
  /** Actual finish (entered the done gate). null if not yet done. */
  finish: number | null;
  /** Whether `start` fell back to the issue's creation date. */
  startFromCreation: boolean;
  segments: PhaseSegment[];
  blocked: BlockedInterval[];
}
