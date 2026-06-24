import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useActiveAccount } from "../../store/accounts";
import { searchAssignableUsers } from "../../lib/jira/api";
import { Avatar } from "./Avatar";
import type { JiraUser } from "../../types/jira";

interface Props {
  projectKey: string | undefined;
  value?: JiraUser | null;
  onChange: (user: JiraUser | null) => void;
  disabled?: boolean;
}

/** Searchable assignee picker scoped to a project's assignable users. */
export function UserSelect({ projectKey, value, onChange, disabled }: Props) {
  const account = useActiveAccount();
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  const [debounced, setDebounced] = useState("");
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(term), 250);
    return () => clearTimeout(t);
  }, [term]);

  useEffect(() => {
    function onClickAway(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node))
        setOpen(false);
    }
    document.addEventListener("mousedown", onClickAway);
    return () => document.removeEventListener("mousedown", onClickAway);
  }, []);

  const results = useQuery({
    queryKey: ["assignable", account?.id, projectKey, debounced],
    enabled: !!account && !!projectKey && open,
    staleTime: 60_000,
    queryFn: () => searchAssignableUsers(account!, projectKey!, debounced),
  });

  function choose(user: JiraUser | null) {
    onChange(user);
    setOpen(false);
    setTerm("");
  }

  return (
    <div ref={boxRef} className="relative">
      <button
        type="button"
        disabled={disabled || !projectKey}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-2 rounded border border-[#dfe1e6] bg-white px-2 py-1.5 text-left text-sm text-[#172b4d] hover:border-[#b3bac5] disabled:opacity-50"
      >
        <Avatar user={value} size={20} />
        <span className={value ? "" : "text-[#7a869a]"}>
          {value?.displayName ?? "Unassigned"}
        </span>
      </button>

      {open && (
        <div className="absolute z-10 mt-1 w-full overflow-hidden rounded border border-[#dfe1e6] bg-white shadow-lg">
          <input
            autoFocus
            value={term}
            onChange={(e) => setTerm(e.target.value)}
            placeholder="Search people…"
            className="w-full border-b border-[#f0f1f3] px-2 py-1.5 text-sm outline-none"
          />
          <ul className="max-h-56 overflow-y-auto">
            <li>
              <button
                type="button"
                onClick={() => choose(null)}
                className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-sm hover:bg-[#f4f5f7]"
              >
                <Avatar user={null} size={20} />
                Unassigned
              </button>
            </li>
            {results.isLoading && (
              <li className="px-2 py-2 text-xs text-[#7a869a]">Searching…</li>
            )}
            {results.data?.map((u) => (
              <li key={u.accountId}>
                <button
                  type="button"
                  onClick={() => choose(u)}
                  className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-sm hover:bg-[#f4f5f7]"
                >
                  <Avatar user={u} size={20} />
                  {u.displayName}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
