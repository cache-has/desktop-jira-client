import { Link } from "react-router-dom";
import { useFavouriteFilters } from "../lib/jira/hooks";

/** Sidebar list of the user's favourite saved filters. */
export function FiltersNav() {
  const { data: filters, isLoading } = useFavouriteFilters();

  if (isLoading)
    return <div className="px-3 py-1 text-xs text-[#7a869a]">Loading…</div>;
  if (!filters?.length)
    return (
      <div className="px-3 py-1 text-xs text-[#7a869a]">No saved filters</div>
    );

  return (
    <div className="flex flex-col gap-0.5">
      {filters.map((f) => (
        <Link
          key={f.id}
          to={`/search?jql=${encodeURIComponent(f.jql)}`}
          title={f.jql}
          className="block truncate rounded px-3 py-1.5 text-sm text-[#42526e] hover:bg-[#ebecf0]"
        >
          {f.name}
        </Link>
      ))}
    </div>
  );
}
