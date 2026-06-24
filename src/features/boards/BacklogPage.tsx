import { useState } from "react";
import { useParams } from "react-router-dom";
import {
  DndContext,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  useBoardConfiguration,
  useSprints,
  useSprintIssues,
  useBacklogIssues,
} from "../../lib/jira/hooks";
import { useMoveToSprint, useMoveToBacklog } from "../../lib/jira/mutations";
import { useSelectedIssue } from "../../lib/useSelectedIssue";
import { IssueRow } from "../../components/IssueRow";
import { BoardHeader } from "./BoardHeader";
import type { Issue, Sprint } from "../../types/jira";

const BACKLOG = "backlog";
const sprintContainer = (id: number) => `sprint:${id}`;

export function BacklogPage() {
  const { boardId: boardIdParam } = useParams();
  const boardId = boardIdParam ? Number(boardIdParam) : undefined;
  const { openIssue } = useSelectedIssue();

  const config = useBoardConfiguration(boardId);
  const sprints = useSprints(boardId);
  const backlog = useBacklogIssues(boardId);
  const moveToSprint = useMoveToSprint();
  const moveToBacklog = useMoveToBacklog();

  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
  );

  async function handleDragEnd(event: DragEndEvent) {
    const issueKey = event.active.id as string;
    const from = event.active.data.current?.from as string | undefined;
    const to = event.over?.id as string | undefined;
    if (!to || to === from) return;

    setError(null);
    setPending(issueKey);
    try {
      if (to === BACKLOG) {
        await moveToBacklog.mutateAsync({ issueKeys: [issueKey] });
      } else if (to.startsWith("sprint:")) {
        await moveToSprint.mutateAsync({
          sprintId: Number(to.slice("sprint:".length)),
          issueKeys: [issueKey],
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="flex h-full flex-col">
      <BoardHeader boardId={boardId!} title={config.data?.name} />
      {error && (
        <div className="bg-[#ffebe6] px-6 py-2 text-sm text-[#bf2600]">
          {error}
        </div>
      )}
      <div className="flex-1 overflow-y-auto p-4">
        <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
          <div className="mx-auto max-w-3xl space-y-4">
            {sprints.data?.map((sprint) => (
              <SprintSection
                key={sprint.id}
                boardId={boardId!}
                sprint={sprint}
                pending={pending}
                onOpen={openIssue}
              />
            ))}

            <DroppableSection
              id={BACKLOG}
              title="Backlog"
              count={backlog.data?.length}
            >
              {backlog.isLoading ? (
                <Hint>Loading backlog…</Hint>
              ) : backlog.isError ? (
                <Hint error>{(backlog.error as Error).message}</Hint>
              ) : backlog.data && backlog.data.length > 0 ? (
                backlog.data.map((issue) => (
                  <DraggableRow
                    key={issue.id}
                    issue={issue}
                    from={BACKLOG}
                    dimmed={pending === issue.key}
                    onOpen={openIssue}
                  />
                ))
              ) : (
                <Hint>No issues in the backlog.</Hint>
              )}
            </DroppableSection>
          </div>
        </DndContext>
      </div>
    </div>
  );
}

function SprintSection({
  boardId,
  sprint,
  pending,
  onOpen,
}: {
  boardId: number;
  sprint: Sprint;
  pending: string | null;
  onOpen: (key: string) => void;
}) {
  const issues = useSprintIssues(boardId, sprint.id);
  const container = sprintContainer(sprint.id);
  return (
    <DroppableSection
      id={container}
      title={sprint.name}
      count={issues.data?.length}
      badge={sprint.state}
      goal={sprint.goal}
    >
      {issues.isLoading ? (
        <Hint>Loading…</Hint>
      ) : issues.data && issues.data.length > 0 ? (
        issues.data.map((issue) => (
          <DraggableRow
            key={issue.id}
            issue={issue}
            from={container}
            dimmed={pending === issue.key}
            onOpen={onOpen}
          />
        ))
      ) : (
        <Hint>Drag issues here to plan this sprint.</Hint>
      )}
    </DroppableSection>
  );
}

function DroppableSection({
  id,
  title,
  count,
  badge,
  goal,
  children,
}: {
  id: string;
  title: string;
  count?: number;
  badge?: string;
  goal?: string;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return (
    <section
      ref={setNodeRef}
      className={`overflow-hidden rounded-lg border bg-white ${
        isOver ? "border-[#4c9aff] ring-2 ring-[#4c9aff]/30" : "border-[#dfe1e6]"
      }`}
    >
      <div className="flex items-center gap-2 border-b border-[#dfe1e6] bg-[#f4f5f7] px-3 py-2">
        <span className="text-sm font-semibold text-[#172b4d]">{title}</span>
        {badge && (
          <span className="rounded bg-[#deebff] px-1.5 py-0.5 text-[10px] font-semibold uppercase text-[#0052cc]">
            {badge}
          </span>
        )}
        {count != null && (
          <span className="ml-auto text-xs text-[#7a869a]">{count} issues</span>
        )}
      </div>
      {goal && (
        <div className="border-b border-[#f0f1f3] px-3 py-1.5 text-xs text-[#5e6c84]">
          {goal}
        </div>
      )}
      <div className="min-h-[2.5rem]">{children}</div>
    </section>
  );
}

function DraggableRow({
  issue,
  from,
  dimmed,
  onOpen,
}: {
  issue: Issue;
  from: string;
  dimmed: boolean;
  onOpen: (key: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({ id: issue.key, data: { from } });
  const style: React.CSSProperties = {
    opacity: isDragging || dimmed ? 0.5 : 1,
    transform: transform
      ? `translate(${transform.x}px, ${transform.y}px)`
      : undefined,
    zIndex: isDragging ? 50 : undefined,
    position: "relative",
  };
  return (
    <div ref={setNodeRef} style={style} {...listeners} {...attributes}>
      <IssueRow issue={issue} onClick={onOpen} />
    </div>
  );
}

function Hint({
  children,
  error,
}: {
  children: React.ReactNode;
  error?: boolean;
}) {
  return (
    <div
      className={`px-3 py-3 text-sm ${error ? "text-[#bf2600]" : "text-[#7a869a]"}`}
    >
      {children}
    </div>
  );
}
