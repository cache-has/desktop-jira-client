import { NavLink } from "react-router-dom";
import { useBoards } from "../lib/jira/hooks";

const itemClass = ({ isActive }: { isActive: boolean }) =>
  [
    "block truncate rounded px-3 py-1.5 text-sm transition-colors",
    isActive
      ? "bg-[#e9f2ff] text-[#0052cc]"
      : "text-[#42526e] hover:bg-[#ebecf0]",
  ].join(" ");

/** Sidebar list of all boards for the active account. */
export function BoardsNav() {
  const { data: boards, isLoading, isError } = useBoards();

  if (isLoading)
    return <div className="px-3 py-1 text-xs text-[#7a869a]">Loading…</div>;
  if (isError)
    return (
      <div className="px-3 py-1 text-xs text-[#bf2600]">
        Couldn’t load boards
      </div>
    );
  if (!boards?.length)
    return <div className="px-3 py-1 text-xs text-[#7a869a]">No boards</div>;

  return (
    <div className="flex flex-col gap-0.5">
      {boards.map((b) => (
        <NavLink key={b.id} to={`/boards/${b.id}`} className={itemClass}>
          {b.location?.projectKey ? (
            <span className="text-[#7a869a]">{b.location.projectKey} · </span>
          ) : null}
          {b.name}
        </NavLink>
      ))}
    </div>
  );
}
