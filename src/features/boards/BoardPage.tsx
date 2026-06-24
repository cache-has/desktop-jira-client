import { useMemo, useState } from "react";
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
import { useQueryClient } from "@tanstack/react-query";
import { useBoardConfiguration, useBoardIssues } from "../../lib/jira/hooks";
import { useSelectedIssue } from "../../lib/useSelectedIssue";
import { useActiveAccount } from "../../store/accounts";
import { getTransitions, transitionIssue } from "../../lib/jira/api";
import { IssueCard } from "../../components/IssueCard";
import { BoardHeader } from "./BoardHeader";
import {
  TransitionDialog,
  transitionNeedsScreen,
} from "../issues/TransitionDialog";
import type { Issue, Transition } from "../../types/jira";

interface ColumnData {
  name: string;
  statusIds: string[];
  issues: Issue[];
}

export function BoardPage() {
  const { boardId: boardIdParam } = useParams();
  const boardId = boardIdParam ? Number(boardIdParam) : undefined;
  const { openIssue } = useSelectedIssue();
  const account = useActiveAccount();
  const qc = useQueryClient();

  const config = useBoardConfiguration(boardId);
  const issuesQuery = useBoardIssues(boardId);

  const [pending, setPending] = useState<Set<string>>(new Set());
  const [moveError, setMoveError] = useState<string | null>(null);
  const [screen, setScreen] = useState<{
    issueKey: string;
    transition: Transition;
  } | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
  );

  const columns: ColumnData[] = useMemo(() => {
    const cols = config.data?.columnConfig.columns ?? [];
    const statusToCol = new Map<string, string>();
    cols.forEach((c) => c.statuses.forEach((s) => statusToCol.set(s.id, c.name)));

    const grouped = new Map<string, Issue[]>();
    cols.forEach((c) => grouped.set(c.name, []));
    (issuesQuery.data ?? []).forEach((issue) => {
      const colName = issue.fields.status
        ? statusToCol.get(issue.fields.status.id)
        : undefined;
      if (colName && grouped.has(colName)) grouped.get(colName)!.push(issue);
    });
    return cols.map((c) => ({
      name: c.name,
      statusIds: c.statuses.map((s) => s.id),
      issues: grouped.get(c.name) ?? [],
    }));
  }, [config.data, issuesQuery.data]);

  async function handleDragEnd(event: DragEndEvent) {
    const issueKey = event.active.id as string;
    const targetColName = event.over?.id as string | undefined;
    if (!targetColName || !account) return;

    const target = columns.find((c) => c.name === targetColName);
    const issue = issuesQuery.data?.find((i) => i.key === issueKey);
    if (!target || !issue) return;

    // Already in this column — nothing to do.
    if (issue.fields.status && target.statusIds.includes(issue.fields.status.id))
      return;

    setMoveError(null);
    setPending((p) => new Set(p).add(issueKey));
    try {
      const transitions = await getTransitions(account, issueKey);
      const match = transitions.find((t) => target.statusIds.includes(t.to.id));
      if (!match) {
        setMoveError(
          `“${issueKey}” can’t move to ${targetColName} — no workflow transition allows it.`,
        );
        return;
      }
      // Transition requires a screen — collect fields via the dialog instead.
      if (transitionNeedsScreen(match)) {
        setScreen({ issueKey, transition: match });
        return;
      }
      await transitionIssue(account, issueKey, match.id);
      await qc.invalidateQueries({ queryKey: ["board-issues"] });
      qc.invalidateQueries({ queryKey: ["issue"] });
    } catch (err) {
      setMoveError(err instanceof Error ? err.message : String(err));
    } finally {
      setPending((p) => {
        const next = new Set(p);
        next.delete(issueKey);
        return next;
      });
    }
  }

  return (
    <div className="flex h-full flex-col">
      <BoardHeader boardId={boardId!} title={config.data?.name} />

      {moveError && (
        <div className="bg-[#ffebe6] px-6 py-2 text-sm text-[#bf2600]">
          {moveError}
        </div>
      )}

      {config.isError || issuesQuery.isError ? (
        <ErrorState
          message={
            (config.error as Error)?.message ??
            (issuesQuery.error as Error)?.message ??
            "Failed to load board."
          }
        />
      ) : config.isLoading ? (
        <CenteredHint>Loading board…</CenteredHint>
      ) : (
        <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
          <div className="flex flex-1 gap-3 overflow-x-auto bg-[#f4f5f7] p-4">
            {columns.map((col) => (
              <Column key={col.name} name={col.name} count={col.issues.length}>
                {issuesQuery.isLoading ? (
                  <div className="px-1 py-2 text-xs text-[#7a869a]">Loading…</div>
                ) : (
                  col.issues.map((issue) => (
                    <DraggableCard
                      key={issue.id}
                      issue={issue}
                      dimmed={pending.has(issue.key)}
                      onClick={openIssue}
                    />
                  ))
                )}
              </Column>
            ))}
            {columns.length === 0 && (
              <CenteredHint>This board has no columns configured.</CenteredHint>
            )}
          </div>
        </DndContext>
      )}

      {screen && (
        <TransitionDialog
          issueKey={screen.issueKey}
          projectKey={screen.issueKey.split("-")[0]}
          transition={screen.transition}
          onClose={() => setScreen(null)}
          onDone={() => {
            setScreen(null);
            qc.invalidateQueries({ queryKey: ["board-issues"] });
          }}
        />
      )}
    </div>
  );
}

function Column({
  name,
  count,
  children,
}: {
  name: string;
  count: number;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: name });
  return (
    <div
      ref={setNodeRef}
      className={`flex w-72 shrink-0 flex-col rounded-lg ${
        isOver ? "bg-[#d2e5ff]" : "bg-[#ebecf0]"
      }`}
    >
      <div className="flex items-center justify-between px-3 py-2.5">
        <span className="text-xs font-semibold uppercase tracking-wide text-[#5e6c84]">
          {name}
        </span>
        <span className="text-xs text-[#7a869a]">{count}</span>
      </div>
      <div className="flex flex-1 flex-col gap-2 overflow-y-auto px-2 pb-2">
        {children}
      </div>
    </div>
  );
}

function DraggableCard({
  issue,
  dimmed,
  onClick,
}: {
  issue: Issue;
  dimmed: boolean;
  onClick: (key: string) => void;
}) {
  const { attributes, listeners, setNodeRef, transform, isDragging } =
    useDraggable({ id: issue.key });
  const style: React.CSSProperties = {
    opacity: isDragging || dimmed ? 0.5 : 1,
    transform: transform
      ? `translate(${transform.x}px, ${transform.y}px)`
      : undefined,
    zIndex: isDragging ? 50 : undefined,
  };
  return (
    <div ref={setNodeRef} style={style} {...listeners} {...attributes}>
      <IssueCard issue={issue} onClick={onClick} />
    </div>
  );
}

function CenteredHint({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid flex-1 place-items-center text-sm text-[#5e6c84]">
      {children}
    </div>
  );
}

function ErrorState({ message }: { message: string }) {
  return (
    <div className="grid flex-1 place-items-center p-8">
      <div className="max-w-md rounded border border-[#ffbdad] bg-[#ffebe6] px-4 py-3 text-sm text-[#bf2600]">
        {message}
      </div>
    </div>
  );
}
