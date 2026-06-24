import { NavLink } from "react-router-dom";

const tabClass = ({ isActive }: { isActive: boolean }) =>
  [
    "border-b-2 px-1 pb-2 text-sm font-medium transition-colors",
    isActive
      ? "border-[#0052cc] text-[#0052cc]"
      : "border-transparent text-[#5e6c84] hover:text-[#172b4d]",
  ].join(" ");

interface Props {
  boardId: number;
  title?: string;
}

export function BoardHeader({ boardId, title }: Props) {
  return (
    <div className="border-b border-[#dfe1e6] px-6 pt-5">
      <h1 className="mb-3 text-lg font-semibold text-[#172b4d]">
        {title ?? "Board"}
      </h1>
      <nav className="flex gap-5">
        <NavLink to={`/boards/${boardId}`} end className={tabClass}>
          Board
        </NavLink>
        <NavLink to={`/boards/${boardId}/backlog`} className={tabClass}>
          Backlog
        </NavLink>
      </nav>
    </div>
  );
}
