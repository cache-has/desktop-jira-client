import { useState } from "react";
import { useAccounts, type Account } from "../../store/accounts";
import { saveToken, deleteToken } from "../../lib/jira/client";
import { getMyself } from "../../lib/jira/api";
import { maxExpiryDate, todayDate } from "../../lib/tokenExpiry";

/** Normalize a site value into a clean https base URL. */
function normalizeBaseUrl(input: string): string {
  let v = input.trim();
  if (!v) return v;
  if (!/^https?:\/\//i.test(v)) v = `https://${v}`;
  return v.replace(/\/+$/, "");
}

interface Props {
  onDone: () => void;
  onCancel: () => void;
}

export function AddAccountForm({ onDone, onCancel }: Props) {
  const addAccount = useAccounts((s) => s.addAccount);

  const [name, setName] = useState("");
  const [site, setSite] = useState("");
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [expiry, setExpiry] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const baseUrl = normalizeBaseUrl(site);
  const canSubmit = baseUrl && email.trim() && token.trim() && !busy;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    setError(null);

    const id = crypto.randomUUID();
    try {
      // Store the secret first so the verification request can read it.
      await saveToken(id, token.trim());
      const me = await getMyself({ id, baseUrl, email: email.trim() });

      const account: Account = {
        id,
        name: name.trim() || me.displayName || baseUrl,
        baseUrl,
        email: email.trim(),
        jiraAccountId: me.accountId,
        displayName: me.displayName,
        avatarUrl: me.avatarUrls?.["48x48"] ?? me.avatarUrls?.["32x32"],
        tokenExpiresAt: expiry || undefined,
      };
      await addAccount(account);
      onDone();
    } catch (err) {
      // Roll back the stored token if verification failed.
      await deleteToken(id).catch(() => undefined);
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-4 rounded-lg border border-[#dfe1e6] bg-white p-5"
    >
      <Field label="Account label (optional)">
        <input
          className={inputClass}
          placeholder="Work Jira"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </Field>

      <Field label="Site URL">
        <input
          className={inputClass}
          placeholder="your-domain.atlassian.net"
          value={site}
          onChange={(e) => setSite(e.target.value)}
          autoCapitalize="off"
          autoCorrect="off"
        />
      </Field>

      <Field label="Email">
        <input
          type="email"
          className={inputClass}
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoCapitalize="off"
          autoCorrect="off"
        />
      </Field>

      <Field label="API token">
        <input
          type="password"
          className={inputClass}
          placeholder="Paste your Atlassian API token"
          value={token}
          onChange={(e) => setToken(e.target.value)}
        />
        <p className="mt-1 text-xs text-[#7a869a]">
          Create one at id.atlassian.com → Security → API tokens. Stored
          securely in your macOS Keychain.
        </p>
      </Field>

      <Field label="Token expiry (optional)">
        <input
          type="date"
          className={inputClass}
          value={expiry}
          min={todayDate()}
          max={maxExpiryDate()}
          onChange={(e) => setExpiry(e.target.value)}
        />
        <p className="mt-1 text-xs text-[#7a869a]">
          Atlassian tokens expire (max 1 year). Enter the date you chose so the
          app can remind you before it lapses.
        </p>
      </Field>

      {error && (
        <div className="rounded border border-[#ffbdad] bg-[#ffebe6] px-3 py-2 text-sm text-[#bf2600]">
          {error}
        </div>
      )}

      <div className="flex justify-end gap-2 pt-1">
        <button
          type="button"
          onClick={onCancel}
          className="rounded px-3 py-2 text-sm font-medium text-[#42526e] hover:bg-[#ebecf0]"
          disabled={busy}
        >
          Cancel
        </button>
        <button
          type="submit"
          disabled={!canSubmit}
          className="rounded bg-[#0052cc] px-4 py-2 text-sm font-medium text-white hover:bg-[#0747a6] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? "Verifying…" : "Connect"}
        </button>
      </div>
    </form>
  );
}

const inputClass =
  "w-full rounded border border-[#dfe1e6] bg-white px-3 py-2 text-sm text-[#172b4d] outline-none focus:border-[#4c9aff]";

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-semibold text-[#5e6c84]">
        {label}
      </span>
      {children}
    </label>
  );
}
