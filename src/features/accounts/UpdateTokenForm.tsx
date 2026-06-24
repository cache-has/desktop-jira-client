import { useState } from "react";
import { useAccounts, type Account } from "../../store/accounts";
import { saveToken, deleteToken } from "../../lib/jira/client";
import { getMyself } from "../../lib/jira/api";
import { maxExpiryDate, todayDate } from "../../lib/tokenExpiry";

interface Props {
  account: Account;
  onDone: () => void;
  onCancel: () => void;
}

export function UpdateTokenForm({ account, onDone, onCancel }: Props) {
  const updateAccount = useAccounts((s) => s.updateAccount);
  const setAuthError = useAccounts((s) => s.setAuthError);

  const [token, setToken] = useState("");
  const [expiry, setExpiry] = useState(account.tokenExpiresAt ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!token.trim() || busy) return;
    setBusy(true);
    setError(null);

    // Verify under a temp keychain entry so a bad token never overwrites a
    // currently-working one.
    const verifyId = `${account.id}__verify`;
    try {
      await saveToken(verifyId, token.trim());
      await getMyself({
        id: verifyId,
        baseUrl: account.baseUrl,
        email: account.email,
      });

      // Verified — promote it to the real entry.
      await saveToken(account.id, token.trim());
      await updateAccount(account.id, { tokenExpiresAt: expiry || undefined });
      setAuthError(account.id, false);
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      await deleteToken(verifyId).catch(() => undefined);
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-3 rounded-lg border border-[#dfe1e6] bg-[#f4f5f7] p-4"
    >
      <label className="block">
        <span className="mb-1 block text-xs font-semibold text-[#5e6c84]">
          New API token
        </span>
        <input
          type="password"
          autoFocus
          className={inputClass}
          placeholder="Paste a new Atlassian API token"
          value={token}
          onChange={(e) => setToken(e.target.value)}
        />
      </label>

      <label className="block">
        <span className="mb-1 block text-xs font-semibold text-[#5e6c84]">
          New expiry (optional)
        </span>
        <input
          type="date"
          className={inputClass}
          value={expiry}
          min={todayDate()}
          max={maxExpiryDate()}
          onChange={(e) => setExpiry(e.target.value)}
        />
      </label>

      {error && (
        <div className="rounded border border-[#ffbdad] bg-[#ffebe6] px-3 py-2 text-sm text-[#bf2600]">
          {error}
        </div>
      )}

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="rounded px-3 py-1.5 text-sm font-medium text-[#42526e] hover:bg-[#ebecf0]"
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={!token.trim() || busy}
          className="rounded bg-[#0052cc] px-4 py-1.5 text-sm font-medium text-white hover:bg-[#0747a6] disabled:opacity-50"
        >
          {busy ? "Verifying…" : "Update token"}
        </button>
      </div>
    </form>
  );
}

const inputClass =
  "w-full rounded border border-[#dfe1e6] bg-white px-3 py-2 text-sm text-[#172b4d] outline-none focus:border-[#4c9aff]";
