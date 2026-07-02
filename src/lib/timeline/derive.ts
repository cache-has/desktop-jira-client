import type { ChangeHistory } from "../../types/jira";
import type { DerivedSchedule, PhaseSegment, BlockedInterval } from "../../types/timeline";
import { WORKFLOW, PHASE_BY_STATUS, UNKNOWN_PHASE_COLOR } from "./config";

interface StatusPoint {
  status: string;
  at: number; // epoch ms — when the issue entered this status
}

/** Phase statuses that count as "real work" for start detection (excludes Blocked). */
const WORKING_STATUSES = new Set(WORKFLOW.phases.map((p) => p.status));

/**
 * Reconstruct an issue's actual timeline from its changelog.
 *
 * - **start** = first transition into a working status (the start gate, normally
 *   "In Design"). Falls back to the creation date if the issue was *created*
 *   already in a working status (no transition exists to observe).
 * - **finish** = first transition into the done gate ("Deployed to Dev").
 * - **segments** = the stretches spent in each working phase, in order.
 * - **blocked** = stretches spent in the Blocked overlay state.
 *
 * `createdMs` / `currentStatus` come from the issue fields and are optional —
 * they only matter for the created-already-in-status edge case.
 */
export function deriveSchedule(
  histories: ChangeHistory[],
  createdMs: number | undefined,
  currentStatus: string | undefined,
  now: number = Date.now(),
): DerivedSchedule {
  // 1. Status transitions, oldest first.
  const events = histories
    .flatMap((h) => {
      const at = Date.parse(h.created);
      return h.items
        .filter((i) => i.field === "status" && i.toString)
        .map((i) => ({ at, to: i.toString as string, from: i.fromString ?? undefined }));
    })
    .filter((e) => Number.isFinite(e.at))
    .sort((a, b) => a.at - b.at);

  // 2. Ordered status points. The initial status (before any change) starts at
  //    creation; the changelog only records *changes*, so we infer it.
  const initialStatus = events.length ? events[0].from : currentStatus;
  const points: StatusPoint[] = [];
  if (initialStatus && createdMs !== undefined && Number.isFinite(createdMs)) {
    points.push({ status: initialStatus, at: createdMs });
  }
  for (const e of events) points.push({ status: e.to, at: e.at });

  if (points.length === 0) {
    return { start: null, finish: null, startFromCreation: false, segments: [], blocked: [] };
  }

  // 3. Start = first entry into a working status.
  let start: number | null = null;
  let startFromCreation = false;
  for (const p of points) {
    if (WORKING_STATUSES.has(p.status)) {
      start = p.at;
      startFromCreation = p === points[0];
      break;
    }
  }
  // Degenerate: jumped straight to done without any tracked working status.
  if (start === null) {
    const done = points.find((p) => p.status === WORKFLOW.doneGate);
    if (done) {
      start = done.at;
      startFromCreation = done === points[0];
    }
  }

  // 4. Finish = first entry into the done gate.
  const donePoint = points.find((p) => p.status === WORKFLOW.doneGate);
  const finish = donePoint ? donePoint.at : null;

  if (start === null) {
    return { start: null, finish, startFromCreation, segments: [], blocked: [] };
  }

  // 5. Walk intervals, clipped to [start, finish ?? now], classifying each.
  const endCap = finish ?? now;
  const segments: PhaseSegment[] = [];
  const blocked: BlockedInterval[] = [];
  for (let i = 0; i < points.length; i++) {
    const s = Math.max(points[i].at, start);
    const rawEnd = i + 1 < points.length ? points[i + 1].at : endCap;
    const e = Math.min(rawEnd, endCap);
    if (e <= s) continue; // wholly outside the active window

    const status = points[i].status;
    if (status === WORKFLOW.blockedStatus) {
      blocked.push({ start: s, end: e });
    } else if (status === WORKFLOW.doneGate || WORKFLOW.preWork.includes(status)) {
      // done gate marks the end; pre-work is never drawn.
      continue;
    } else {
      const phase = PHASE_BY_STATUS[status];
      segments.push({
        phaseKey: phase?.key ?? "other",
        label: phase?.label ?? status,
        color: phase?.color ?? UNKNOWN_PHASE_COLOR,
        start: s,
        end: e,
      });
    }
  }

  return { start, finish, startFromCreation, segments, blocked };
}
