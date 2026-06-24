import { useAccounts } from "../store/accounts";

/** Compact account selector shown in the sidebar. */
export function AccountSwitcher() {
  const accounts = useAccounts((s) => s.accounts);
  const activeId = useAccounts((s) => s.activeId);
  const setActive = useAccounts((s) => s.setActive);

  if (accounts.length === 0) {
    return (
      <div className="rounded border border-dashed border-[#dfe1e6] px-3 py-2 text-xs text-[#7a869a]">
        No accounts yet
      </div>
    );
  }

  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-[#7a869a]">
        Active account
      </span>
      <select
        className="w-full rounded border border-[#dfe1e6] bg-white px-2 py-1.5 text-sm text-[#172b4d] outline-none focus:border-[#4c9aff]"
        value={activeId ?? ""}
        onChange={(e) => void setActive(e.target.value)}
      >
        {accounts.map((a) => (
          <option key={a.id} value={a.id}>
            {a.name}
          </option>
        ))}
      </select>
    </label>
  );
}
