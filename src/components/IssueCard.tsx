import type { Issue } from "../types/jira";
import { Avatar } from "./ui/Avatar";

interface Props {
  issue: Issue;
  onClick?: (key: string) => void;
}

/** Compact draggable-looking issue card used on boards and backlog lists. */
export function IssueCard({ issue, onClick }: Props) {
  const { fields } = issue;
  return (
    <button
      onClick={() => onClick?.(issue.key)}
      className="w-full rounded border border-[#dfe1e6] bg-white p-2.5 text-left shadow-sm transition-shadow hover:shadow-md"
    >
      <div className="mb-2 text-sm leading-snug text-[#172b4d]">
        {fields.summary}
      </div>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          {fields.issuetype?.iconUrl && (
            <img
              src={fields.issuetype.iconUrl}
              alt={fields.issuetype.name}
              title={fields.issuetype.name}
              className="h-4 w-4"
            />
          )}
          <span className="text-xs font-medium text-[#5e6c84]">
            {issue.key}
          </span>
          {fields.priority?.iconUrl && (
            <img
              src={fields.priority.iconUrl}
              alt={fields.priority.name}
              title={fields.priority.name}
              className="h-4 w-4"
            />
          )}
        </div>
        <Avatar user={fields.assignee} size={22} />
      </div>
    </button>
  );
}
