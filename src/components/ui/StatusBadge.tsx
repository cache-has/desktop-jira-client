import type { IssueStatus } from "../../types/jira";

const CATEGORY_STYLES: Record<string, string> = {
  new: "bg-[#dfe1e6] text-[#42526e]",
  indeterminate: "bg-[#deebff] text-[#0052cc]",
  done: "bg-[#e3fcef] text-[#006644]",
};

export function StatusBadge({ status }: { status?: IssueStatus }) {
  if (!status) return null;
  const key = status.statusCategory?.key ?? "new";
  const style = CATEGORY_STYLES[key] ?? CATEGORY_STYLES.new;
  return (
    <span
      className={`inline-block rounded px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide ${style}`}
    >
      {status.name}
    </span>
  );
}
