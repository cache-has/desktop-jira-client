import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useJqlSearch } from "../../lib/jira/hooks";
import { useSelectedIssue } from "../../lib/useSelectedIssue";
import { IssueRow } from "../../components/IssueRow";

const DEFAULT_JQL = "order by updated DESC";

export function SearchPage() {
  const [params] = useSearchParams();
  const urlJql = params.get("jql");
  const [draft, setDraft] = useState(urlJql ?? DEFAULT_JQL);
  const [jql, setJql] = useState(urlJql ?? DEFAULT_JQL);
  const { openIssue } = useSelectedIssue();

  // Run a filter's JQL when navigated to via ?jql=…
  useEffect(() => {
    if (urlJql != null) {
      setDraft(urlJql);
      setJql(urlJql);
    }
  }, [urlJql]);

  const search = useJqlSearch(jql, true);

  function run(e: React.FormEvent) {
    e.preventDefault();
    setJql(draft.trim() || DEFAULT_JQL);
  }

  return (
    <div className="flex h-full flex-col">
      <form
        onSubmit={run}
        className="flex items-end gap-2 border-b border-[#dfe1e6] px-6 py-4"
      >
        <label className="flex-1">
          <span className="mb-1 block text-xs font-semibold text-[#5e6c84]">
            JQL
          </span>
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder='e.g. assignee = currentUser() AND statusCategory != Done'
            spellCheck={false}
            className="w-full rounded border border-[#dfe1e6] bg-white px-3 py-2 font-mono text-sm text-[#172b4d] outline-none focus:border-[#4c9aff]"
          />
        </label>
        <button
          type="submit"
          className="rounded bg-[#0052cc] px-4 py-2 text-sm font-medium text-white hover:bg-[#0747a6]"
        >
          Search
        </button>
      </form>

      <div className="flex-1 overflow-y-auto">
        {search.isLoading ? (
          <Centered>Searching…</Centered>
        ) : search.isError ? (
          <div className="p-6">
            <div className="rounded border border-[#ffbdad] bg-[#ffebe6] px-4 py-3 text-sm text-[#bf2600]">
              {(search.error as Error).message}
            </div>
          </div>
        ) : !search.data?.issues.length ? (
          <Centered>No issues match this query.</Centered>
        ) : (
          <div>
            <div className="px-6 py-2 text-xs text-[#7a869a]">
              {search.data.issues.length} result
              {search.data.issues.length === 1 ? "" : "s"}
              {search.data.isLast === false ? " (more available)" : ""}
            </div>
            <div className="px-3">
              {search.data.issues.map((issue) => (
                <IssueRow key={issue.id} issue={issue} onClick={openIssue} />
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid h-full place-items-center text-sm text-[#5e6c84]">
      {children}
    </div>
  );
}
