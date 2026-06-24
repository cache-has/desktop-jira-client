import type { Issue } from "../types/jira";
import { Avatar } from "./ui/Avatar";
import { StatusBadge } from "./ui/StatusBadge";

interface Props {
  issue: Issue;
  onClick?: (key: string) => void;
}

/** Single-line issue representation for list views (backlog, search). */
export function IssueRow({ issue, onClick }: Props) {
  const { fields } = issue;
  return (
    <button
      onClick={() => onClick?.(issue.key)}
      className="flex w-full items-center gap-3 border-b border-[#f0f1f3] px-3 py-2 text-left hover:bg-[#f4f5f7]"
    >
      {fields.issuetype?.iconUrl && (
        <img
          src={fields.issuetype.iconUrl}
          alt={fields.issuetype.name}
          title={fields.issuetype.name}
          className="h-4 w-4 shrink-0"
        />
      )}
      <span className="w-20 shrink-0 text-xs font-medium text-[#5e6c84]">
        {issue.key}
      </span>
      <span className="flex-1 truncate text-sm text-[#172b4d]">
        {fields.summary}
      </span>
      <StatusBadge status={fields.status} />
      {fields.priority?.iconUrl && (
        <img
          src={fields.priority.iconUrl}
          alt={fields.priority.name}
          title={fields.priority.name}
          className="h-4 w-4 shrink-0"
        />
      )}
      <Avatar user={fields.assignee} size={22} />
    </button>
  );
}
