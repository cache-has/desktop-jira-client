import { useEffect, useMemo, useRef, useState } from "react";
import { useActiveAccount } from "../../store/accounts";
import { useBoards, useBoardIssues } from "../../lib/jira/hooks";
import { useTimelineStore } from "../../lib/timeline/store";
import { useDerivedSchedules, useLinkedExtras } from "../../lib/timeline/useDerivedSchedules";
import { MS_PER_DAY, startOfDay, type Zoom } from "../../lib/timeline/scale";
import { exportChartPng, copyChartPng } from "../../lib/timeline/export";
import { GanttChart, type GanttProjectGroup, type GanttActivityRow } from "./GanttChart";
import type { Project, Stage, Activity } from "../../types/timeline";
import type { Issue } from "../../types/jira";

const ZOOMS: Zoom[] = ["day", "week", "month"];

export function TimelinePage() {
  const account = useActiveAccount();
  const accountId = account?.id;
  const now = useMemo(() => Date.now(), []);

  const s = useTimelineStore();

  const [boardId, setBoardId] = useState<number | undefined>();
  const [zoom, setZoom] = useState<Zoom>("week");
  const [selectedProjectId, setSelectedProjectId] = useState<string | undefined>();
  const [exporting, setExporting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const { data: boards } = useBoards();
  const { data: issues, isLoading: issuesLoading } = useBoardIssues(boardId);
  const issueList = useMemo(() => issues ?? [], [issues]);
  const { byKey: schedules, loading: schedulesLoading } = useDerivedSchedules(issueList);

  useEffect(() => {
    void s.init();
  }, [s.init]);
  useEffect(() => {
    // Gate on `loaded` so we never seed before init() has read from disk.
    if (accountId && s.loaded) void s.ensureSeed(accountId);
  }, [accountId, s.loaded, s.ensureSeed]);
  useEffect(() => {
    if (!boardId && boards && boards.length) setBoardId(boards[0].id);
  }, [boards, boardId]);

  const projects: Project[] = useMemo(() => {
    const list = accountId ? s.projects[accountId] ?? [] : [];
    return [...list].sort((a, b) => a.order - b.order);
  }, [s.projects, accountId]);
  const allStages: Stage[] = accountId ? s.stages[accountId] ?? [] : [];
  const allActivities: Activity[] = accountId ? s.activities[accountId] ?? [] : [];

  useEffect(() => {
    if (projects.length && !projects.some((p) => p.id === selectedProjectId)) {
      setSelectedProjectId(projects[0].id);
    }
  }, [projects, selectedProjectId]);

  const boardByKey = useMemo(() => {
    const m: Record<string, Issue> = {};
    for (const iss of issueList) m[iss.key] = iss;
    return m;
  }, [issueList]);
  const extraKeys = useMemo(() => {
    const set = new Set<string>();
    for (const a of allActivities) if (a.issueKey && !boardByKey[a.issueKey]) set.add(a.issueKey);
    return [...set];
  }, [allActivities, boardByKey]);
  const extras = useLinkedExtras(extraKeys);

  function showToast(msg: string) {
    setToast(msg);
    window.setTimeout(() => setToast(null), 2500);
  }
  function summaryFor(key: string): string | undefined {
    return boardByKey[key]?.fields.summary ?? extras[key]?.summary;
  }
  function scheduleFor(key: string) {
    return schedules[key] ?? extras[key]?.schedule;
  }

  // Build the nested Gantt model.
  const groups: GanttProjectGroup[] = useMemo(() => {
    const stagesByProject = (pid: string) =>
      allStages.filter((st) => st.projectId === pid).sort((a, b) => a.order - b.order);

    const buildRow = (a: Activity): GanttActivityRow => {
      const sched = a.issueKey ? scheduleFor(a.issueKey) : undefined;
      const start = sched?.start ?? null;
      const manualMs = a.plannedStartDate ? Date.parse(a.plannedStartDate) : NaN;
      // Planned start: explicit date → derived actual start → (duration but no
      // date) anchor at today so a duration alone still draws a ghost bar.
      let ps: number | undefined;
      if (Number.isFinite(manualMs)) ps = manualMs;
      else if (start != null) ps = start;
      else if (a.plannedDurationDays) ps = startOfDay(now);
      const pe = a.plannedDurationDays && ps != null ? ps + a.plannedDurationDays * MS_PER_DAY : undefined;
      const label = a.name || (a.issueKey ? summaryFor(a.issueKey) ?? a.issueKey : "Untitled");
      return {
        issueKey: a.issueKey ?? "",
        summary: label,
        start,
        finish: sched?.finish ?? null,
        segments: sched?.segments ?? [],
        blocked: sched?.blocked ?? [],
        plannedStart: pe != null ? ps : undefined,
        plannedEnd: pe,
      };
    };

    return projects.map((project) => {
      const stageGroups = stagesByProject(project.id).map((stage) => ({
        stage,
        rows: allActivities.filter((a) => a.stageId === stage.id).map(buildRow),
      }));
      const projectRows = stageGroups.flatMap((g) => g.rows);
      const started = projectRows.filter((r) => r.start != null);
      const plannedRows = projectRows.filter((r) => r.plannedStart != null && r.plannedEnd != null);
      const rollup = {
        actualStart: started.length ? Math.min(...started.map((r) => r.start!)) : null,
        actualEnd: started.length ? Math.max(...started.map((r) => r.finish ?? now)) : null,
        plannedStart: plannedRows.length ? Math.min(...plannedRows.map((r) => r.plannedStart!)) : undefined,
        plannedEnd: plannedRows.length ? Math.max(...plannedRows.map((r) => r.plannedEnd!)) : undefined,
      };
      return { project, stages: stageGroups, rollup };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projects, allStages, allActivities, schedules, extras, now]);

  const hasContent = groups.some((g) => g.stages.some((st) => st.rows.length > 0) || g.rollup.plannedStart != null);
  const linkedKeys = new Set(allActivities.map((a) => a.issueKey).filter(Boolean) as string[]);
  const unlinkedBoardIssues = issueList.filter((i) => !linkedKeys.has(i.key));

  const selectedProject = projects.find((p) => p.id === selectedProjectId);
  const selectedStages = selectedProject
    ? allStages.filter((st) => st.projectId === selectedProject.id).sort((a, b) => a.order - b.order)
    : [];
  const selectedActivities = selectedProject
    ? allActivities.filter((a) => a.projectId === selectedProject.id)
    : [];

  async function onExport() {
    if (!svgRef.current) return;
    setExporting(true);
    try {
      const saved = await exportChartPng(svgRef.current, "timeline.png");
      showToast(saved ? "Chart exported." : "Export cancelled.");
    } catch (e) {
      showToast(`Export failed: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setExporting(false);
    }
  }
  async function onCopy() {
    if (!svgRef.current) return;
    const ok = await copyChartPng(svgRef.current);
    showToast(ok ? "Chart copied to clipboard." : "Clipboard image copy not supported here.");
  }

  if (!account) {
    return (
      <div className="grid h-full place-items-center text-sm text-[#5e6c84]">
        Add a Jira account to start planning a timeline.
      </div>
    );
  }

  // Don't render editors until the store has loaded from disk — otherwise an
  // early mutation could be overwritten when the async load resolves.
  if (!s.loaded) {
    return <div className="grid h-full place-items-center text-sm text-[#5e6c84]">Loading…</div>;
  }

  return (
    <div className="flex h-full flex-col">
      {/* toolbar */}
      <div className="flex shrink-0 flex-wrap items-center gap-3 border-b border-[#dfe1e6] px-5 py-3">
        <h1 className="text-base font-semibold text-[#172b4d]">Timeline</h1>
        <select
          value={boardId ?? ""}
          onChange={(e) => setBoardId(Number(e.target.value) || undefined)}
          className="rounded border border-[#dfe1e6] px-2 py-1 text-sm"
          title="Issues from this board are available to link"
        >
          <option value="">Select a board…</option>
          {boards?.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        <div className="flex overflow-hidden rounded border border-[#dfe1e6]">
          {ZOOMS.map((z) => (
            <button
              key={z}
              onClick={() => setZoom(z)}
              className={`px-3 py-1 text-sm capitalize ${
                zoom === z ? "bg-[#0052cc] text-white" : "bg-white text-[#42526e] hover:bg-[#ebecf0]"
              }`}
            >
              {z}
            </button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-2">
          {(issuesLoading || schedulesLoading) && <span className="text-xs text-[#7a869a]">Loading…</span>}
          <button
            onClick={onCopy}
            disabled={!hasContent}
            className="rounded border border-[#dfe1e6] px-3 py-1 text-sm text-[#42526e] hover:bg-[#ebecf0] disabled:opacity-40"
          >
            Copy PNG
          </button>
          <button
            onClick={onExport}
            disabled={!hasContent || exporting}
            className="rounded bg-[#0052cc] px-3 py-1 text-sm font-medium text-white hover:bg-[#0747a6] disabled:opacity-40"
          >
            {exporting ? "Exporting…" : "Export PNG"}
          </button>
        </div>
      </div>

      {/* chart */}
      <div className="min-h-0 flex-1 overflow-auto bg-white p-4">
        {hasContent ? (
          <GanttChart
            projects={groups}
            zoom={zoom}
            now={now}
            svgRef={svgRef}
            onToggleProject={(id) => accountId && s.toggleProjectCollapsed(accountId, id)}
          />
        ) : (
          <div className="grid h-full place-items-center text-sm text-[#5e6c84]">
            Add activities to a project below — placeholders for unplanned work, or pull issues from the
            board — and assign each to a stage to place it on the timeline.
          </div>
        )}
      </div>

      {/* editors */}
      <div className="flex max-h-[52%] shrink-0 flex-col gap-3 overflow-auto border-t border-[#dfe1e6] bg-[#fafbfc] p-4">
        <ProjectsEditor
          projects={projects}
          selectedId={selectedProjectId}
          onSelect={setSelectedProjectId}
          onAdd={async () => {
            if (!accountId) return;
            const id = await s.addProject(accountId, "New Project");
            setSelectedProjectId(id);
          }}
          onRename={(id, name) => accountId && s.updateProject(accountId, id, { name })}
          onColor={(id, color) => accountId && s.updateProject(accountId, id, { color })}
          onToggle={(id) => accountId && s.toggleProjectCollapsed(accountId, id)}
          onRemove={(id) => accountId && s.removeProject(accountId, id)}
        />

        {selectedProject ? (
          <div className="grid grid-cols-2 gap-4">
            <StagesEditor
              title={`Stages · ${selectedProject.name}`}
              stages={selectedStages}
              onAdd={(name) => accountId && s.addStage(accountId, selectedProject.id, name)}
              onRename={(id, name) => accountId && s.updateStage(accountId, id, { name })}
              onColor={(id, color) => accountId && s.updateStage(accountId, id, { color })}
              onRemove={(id) => accountId && s.removeStage(accountId, id)}
            />
            <ActivitiesEditor
              activities={selectedActivities}
              stages={selectedStages}
              boardIssues={issueList}
              unlinkedBoardIssues={unlinkedBoardIssues}
              summaryFor={summaryFor}
              startedFor={(key) => scheduleFor(key)?.start != null}
              onAddPlaceholder={() => accountId && s.addActivity(accountId, selectedProject.id, { stageId: selectedStages[0]?.id })}
              onAddFromBoard={(iss) =>
                accountId &&
                s.addActivity(accountId, selectedProject.id, {
                  issueKey: iss.key,
                  name: iss.fields.summary ?? iss.key,
                  stageId: selectedStages[0]?.id,
                })
              }
              onPatch={(id, patch) => accountId && s.updateActivity(accountId, id, patch)}
              onRemove={(id) => accountId && s.removeActivity(accountId, id)}
            />
          </div>
        ) : (
          <div className="text-sm text-[#7a869a]">Add a project to begin.</div>
        )}
      </div>

      {toast && (
        <div className="pointer-events-none fixed bottom-4 left-1/2 -translate-x-1/2 rounded bg-[#172b4d] px-4 py-2 text-sm text-white shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}

// --- Projects editor --------------------------------------------------------

function ProjectsEditor({
  projects,
  selectedId,
  onSelect,
  onAdd,
  onRename,
  onColor,
  onToggle,
  onRemove,
}: {
  projects: Project[];
  selectedId?: string;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onRename: (id: string, name: string) => void;
  onColor: (id: string, color: string) => void;
  onToggle: (id: string) => void;
  onRemove: (id: string) => void;
}) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-[#7a869a]">
          Projects ({projects.length})
        </h2>
        <button
          onClick={onAdd}
          className="h-7 whitespace-nowrap rounded border border-[#dfe1e6] bg-white px-2 text-xs text-[#42526e] hover:bg-[#ebecf0]"
        >
          + Project
        </button>
      </div>
      <div className="flex flex-wrap gap-2">
        {projects.map((p) => {
          const selected = p.id === selectedId;
          return (
            <div
              key={p.id}
              onClick={() => onSelect(p.id)}
              className={`flex cursor-pointer items-center gap-1.5 rounded border px-2 py-1 ${
                selected ? "border-[#0052cc] bg-[#e9f2ff]" : "border-[#dfe1e6] bg-white hover:bg-[#ebecf0]"
              }`}
            >
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onToggle(p.id);
                }}
                className="text-xs text-[#5e6c84]"
                title={p.collapsed ? "Expand" : "Collapse"}
              >
                {p.collapsed ? "▸" : "▾"}
              </button>
              <input
                type="color"
                value={p.color}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => onColor(p.id, e.target.value)}
                className="h-5 w-5 shrink-0 cursor-pointer rounded border border-[#dfe1e6] bg-white"
                title="Project colour"
              />
              <input
                value={p.name}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) => onRename(p.id, e.target.value)}
                className="w-32 rounded border border-transparent bg-transparent px-1 py-0.5 text-sm font-medium text-[#172b4d] focus:border-[#dfe1e6] focus:bg-white"
              />
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onRemove(p.id);
                }}
                className="rounded px-1 text-xs text-[#5e6c84] hover:bg-[#dfe1e6]"
                title="Remove project"
              >
                ✕
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// --- Stages editor ----------------------------------------------------------

function StagesEditor({
  title,
  stages,
  onAdd,
  onRename,
  onColor,
  onRemove,
}: {
  title: string;
  stages: Stage[];
  onAdd: (name: string) => void;
  onRename: (id: string, name: string) => void;
  onColor: (id: string, color: string) => void;
  onRemove: (id: string) => void;
}) {
  const [newName, setNewName] = useState("");
  return (
    <div>
      <h2 className="mb-2 truncate text-xs font-semibold uppercase tracking-wide text-[#7a869a]">{title}</h2>
      <div className="space-y-1">
        {stages.map((st) => (
          <div key={st.id} className="flex items-center gap-2">
            <input
              type="color"
              value={st.color}
              onChange={(e) => onColor(st.id, e.target.value)}
              className="h-6 w-6 shrink-0 cursor-pointer rounded border border-[#dfe1e6] bg-white"
              title="Stage colour"
            />
            <input
              value={st.name}
              onChange={(e) => onRename(st.id, e.target.value)}
              className="flex-1 rounded border border-[#dfe1e6] px-2 py-1 text-sm"
            />
            <button
              onClick={() => onRemove(st.id)}
              className="rounded px-2 py-1 text-xs text-[#5e6c84] hover:bg-[#ebecf0]"
              title="Remove stage"
            >
              ✕
            </button>
          </div>
        ))}
      </div>
      <form
        className="mt-2 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const name = newName.trim();
          if (name) {
            onAdd(name);
            setNewName("");
          }
        }}
      >
        <input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="New stage name"
          className="flex-1 rounded border border-[#dfe1e6] px-2 py-1 text-sm"
        />
        <button className="rounded border border-[#dfe1e6] px-3 py-1 text-sm text-[#42526e] hover:bg-[#ebecf0]">
          Add
        </button>
      </form>
    </div>
  );
}

// --- Activities editor ------------------------------------------------------

function ActivitiesEditor({
  activities,
  stages,
  boardIssues,
  unlinkedBoardIssues,
  summaryFor,
  startedFor,
  onAddPlaceholder,
  onAddFromBoard,
  onPatch,
  onRemove,
}: {
  activities: Activity[];
  stages: Stage[];
  boardIssues: Issue[];
  unlinkedBoardIssues: Issue[];
  summaryFor: (key: string) => string | undefined;
  startedFor: (key: string) => boolean;
  onAddPlaceholder: () => void;
  onAddFromBoard: (iss: Issue) => void;
  onPatch: (id: string, patch: Partial<Omit<Activity, "id" | "projectId">>) => void;
  onRemove: (id: string) => void;
}) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-[#7a869a]">
          Activities ({activities.length})
        </h2>
        <div className="flex items-center gap-2">
          <button
            onClick={onAddPlaceholder}
            className="h-7 whitespace-nowrap rounded border border-[#dfe1e6] bg-white px-2 text-xs text-[#42526e] hover:bg-[#ebecf0]"
          >
            + Placeholder
          </button>
          <select
            value=""
            onChange={(e) => {
              const iss = unlinkedBoardIssues.find((i) => i.key === e.target.value);
              if (iss) onAddFromBoard(iss);
            }}
            className="h-7 max-w-[12rem] rounded border border-[#dfe1e6] bg-white px-2 text-xs text-[#42526e] hover:bg-[#ebecf0]"
            title="Add an existing board issue as an activity"
          >
            <option value="">+ From board…</option>
            {unlinkedBoardIssues.map((i) => (
              <option key={i.key} value={i.key}>
                {i.key} — {i.fields.summary}
              </option>
            ))}
          </select>
        </div>
      </div>

      <datalist id="board-keys">
        {boardIssues.map((i) => (
          <option key={i.key} value={i.key}>
            {i.fields.summary}
          </option>
        ))}
      </datalist>

      <div className="space-y-1">
        {activities.length === 0 && (
          <div className="text-sm text-[#7a869a]">No activities yet. Add a placeholder or pull one from the board.</div>
        )}
        {activities.map((a) => {
          const started = a.issueKey ? startedFor(a.issueKey) : false;
          return (
            <div key={a.id} className="flex flex-wrap items-center gap-1.5 text-xs">
              <span
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                  a.issueKey ? (started ? "bg-[#36b37e]" : "bg-[#ffab00]") : "bg-[#c1c7d0]"
                }`}
                title={
                  !a.issueKey ? "Placeholder (no ticket yet)" : started ? "Linked & started" : "Linked, not started"
                }
              />
              <input
                value={a.name}
                onChange={(e) => onPatch(a.id, { name: e.target.value })}
                placeholder="Activity name"
                className="w-40 rounded border border-[#dfe1e6] px-1.5 py-1"
              />
              <select
                value={a.stageId ?? ""}
                onChange={(e) => onPatch(a.id, { stageId: e.target.value || undefined })}
                className="w-28 rounded border border-[#dfe1e6] px-1 py-1"
              >
                <option value="">— Unplaced —</option>
                {stages.map((st) => (
                  <option key={st.id} value={st.id}>
                    {st.name}
                  </option>
                ))}
              </select>
              <input
                type="date"
                value={a.plannedStartDate ?? ""}
                // Native date inputs report "" transiently mid-edit; only commit
                // real values on change, and clear only on an explicit empty blur,
                // so a valid date can't be wiped while it's being entered.
                onChange={(e) => {
                  const v = e.target.value;
                  if (v) onPatch(a.id, { plannedStartDate: v });
                }}
                onBlur={(e) => {
                  if (!e.target.value) onPatch(a.id, { plannedStartDate: undefined });
                }}
                className="rounded border border-[#dfe1e6] px-1 py-1"
                title="Planned start"
              />
              <input
                type="number"
                min={0}
                value={a.plannedDurationDays ?? ""}
                onChange={(e) =>
                  onPatch(a.id, { plannedDurationDays: e.target.value === "" ? undefined : Number(e.target.value) })
                }
                placeholder="days"
                className="w-14 rounded border border-[#dfe1e6] px-1 py-1"
                title="Planned duration (days)"
              />
              <input
                list="board-keys"
                value={a.issueKey ?? ""}
                onChange={(e) => {
                  const key = e.target.value.trim().toUpperCase() || undefined;
                  const patch: Partial<Activity> = { issueKey: key };
                  if (key && (!a.name || a.name === "New activity")) {
                    const summary = summaryFor(key);
                    if (summary) patch.name = summary;
                  }
                  onPatch(a.id, patch);
                }}
                placeholder="link key"
                className="w-24 rounded border border-[#dfe1e6] px-1 py-1"
                title="Link a Jira issue key (type or pick); leave blank for a placeholder"
              />
              <button
                onClick={() => onRemove(a.id)}
                className="rounded px-1.5 py-1 text-[#5e6c84] hover:bg-[#ebecf0]"
                title="Remove activity"
              >
                ✕
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
