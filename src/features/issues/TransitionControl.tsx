import { useState } from "react";
import { useTransitions } from "../../lib/jira/hooks";
import { useTransitionIssue } from "../../lib/jira/mutations";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { TransitionDialog, transitionNeedsScreen } from "./TransitionDialog";
import type { IssueStatus, Transition } from "../../types/jira";

interface Props {
  issueKey: string;
  status?: IssueStatus;
  projectKey?: string;
}

/** Current status plus a dropdown of available workflow transitions. When a
 *  chosen transition requires fields, a dialog collects them first. */
export function TransitionControl({ issueKey, status, projectKey }: Props) {
  const transitions = useTransitions(issueKey);
  const transition = useTransitionIssue();
  const [dialog, setDialog] = useState<Transition | null>(null);

  function onSelect(id: string) {
    const t = transitions.data?.find((x) => x.id === id);
    if (!t) return;
    if (transitionNeedsScreen(t)) {
      setDialog(t);
    } else {
      transition.mutate({ issueKey, transitionId: id });
    }
  }

  return (
    <div className="flex items-center gap-2">
      <StatusBadge status={status} />
      <select
        value=""
        disabled={transition.isPending || transitions.isLoading}
        onChange={(e) => e.target.value && onSelect(e.target.value)}
        className="rounded border border-[#dfe1e6] bg-white px-2 py-1 text-xs text-[#172b4d] outline-none focus:border-[#4c9aff] disabled:opacity-50"
      >
        <option value="">
          {transition.isPending ? "Moving…" : "Move to…"}
        </option>
        {transitions.data?.map((t) => (
          <option key={t.id} value={t.id}>
            {t.to?.name ?? t.name}
          </option>
        ))}
      </select>
      {transition.isError && (
        <span className="text-xs text-[#bf2600]">
          {(transition.error as Error).message}
        </span>
      )}

      {dialog && (
        <TransitionDialog
          issueKey={issueKey}
          projectKey={projectKey}
          transition={dialog}
          onClose={() => setDialog(null)}
          onDone={() => setDialog(null)}
        />
      )}
    </div>
  );
}
