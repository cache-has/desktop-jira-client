import { useEffect, useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { useAccounts } from "../store/accounts";
import { useSelectedIssue } from "../lib/useSelectedIssue";
import { AccountSwitcher } from "./AccountSwitcher";
import { BoardsNav } from "./BoardsNav";
import { FiltersNav } from "./FiltersNav";
import { TokenAlertBanner } from "./TokenAlertBanner";
import { IssueDetailDrawer } from "../features/issues/IssueDetailDrawer";
import { CreateIssueModal } from "../features/issues/CreateIssueModal";

const navItemClass = ({ isActive }: { isActive: boolean }) =>
  [
    "flex items-center gap-2 rounded px-3 py-2 text-sm font-medium transition-colors",
    isActive
      ? "bg-[#e9f2ff] text-[#0052cc]"
      : "text-[#42526e] hover:bg-[#ebecf0]",
  ].join(" ");

const sectionLabel =
  "mt-4 mb-1 px-3 text-xs font-semibold uppercase tracking-wide text-[#7a869a]";

export function AppShell() {
  const init = useAccounts((s) => s.init);
  const loaded = useAccounts((s) => s.loaded);
  const hasAccounts = useAccounts((s) => s.accounts.length > 0);
  const { openIssue } = useSelectedIssue();
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    void init();
  }, [init]);

  return (
    <div className="flex h-full w-full overflow-hidden">
      <aside className="flex w-60 shrink-0 flex-col border-r border-[#dfe1e6] bg-[#f4f5f7]">
        <div className="flex h-14 shrink-0 items-center gap-2 border-b border-[#dfe1e6] px-4">
          <div className="grid h-7 w-7 place-items-center rounded bg-[#0052cc] text-sm font-bold text-white">
            J
          </div>
          <span className="text-sm font-semibold text-[#172b4d]">
            Jira Desktop
          </span>
        </div>

        <div className="shrink-0 space-y-3 border-b border-[#dfe1e6] p-3">
          <AccountSwitcher />
          {hasAccounts && (
            <button
              onClick={() => setCreating(true)}
              className="w-full rounded bg-[#0052cc] px-3 py-2 text-sm font-medium text-white hover:bg-[#0747a6]"
            >
              + Create
            </button>
          )}
        </div>

        <nav className="flex flex-1 flex-col overflow-y-auto p-3">
          <NavLink to="/" end className={navItemClass}>
            Home
          </NavLink>
          {hasAccounts && (
            <NavLink to="/search" className={navItemClass}>
              Search
            </NavLink>
          )}
          {hasAccounts && (
            <NavLink to="/timeline" className={navItemClass}>
              Timeline
            </NavLink>
          )}

          {hasAccounts && (
            <>
              <div className={sectionLabel}>Boards</div>
              <BoardsNav />
              <div className={sectionLabel}>Filters</div>
              <FiltersNav />
            </>
          )}

          <div className={sectionLabel}>Settings</div>
          <NavLink to="/settings/accounts" className={navItemClass}>
            Accounts
          </NavLink>
        </nav>
      </aside>

      <div className="flex flex-1 flex-col overflow-hidden">
        <TokenAlertBanner />
        <main className="flex-1 overflow-y-auto bg-white">
          {loaded ? (
            <Outlet />
          ) : (
            <div className="grid h-full place-items-center text-sm text-[#5e6c84]">
              Loading…
            </div>
          )}
        </main>
      </div>

      <IssueDetailDrawer />

      {creating && (
        <CreateIssueModal
          onClose={() => setCreating(false)}
          onCreated={(key) => {
            setCreating(false);
            openIssue(key);
          }}
        />
      )}
    </div>
  );
}
