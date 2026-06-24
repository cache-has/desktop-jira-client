import { useState } from "react";
import { useAccounts } from "../../store/accounts";
import { AddAccountForm } from "./AddAccountForm";
import { UpdateTokenForm } from "./UpdateTokenForm";
import { getExpiryInfo, expiryLabel, type ExpiryLevel } from "../../lib/tokenExpiry";

const EXPIRY_STYLES: Record<ExpiryLevel, string> = {
  none: "text-[#7a869a]",
  ok: "text-[#006644]",
  soon: "text-[#974f0c]",
  expired: "text-[#bf2600]",
};

export function AccountsPage() {
  const accounts = useAccounts((s) => s.accounts);
  const authErrors = useAccounts((s) => s.authErrors);
  const removeAccount = useAccounts((s) => s.removeAccount);
  const [adding, setAdding] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  return (
    <div className="mx-auto max-w-2xl px-8 py-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-[#172b4d]">Accounts</h1>
          <p className="text-sm text-[#5e6c84]">
            Connect one or more Jira Cloud sites.
          </p>
        </div>
        {!adding && (
          <button
            onClick={() => setAdding(true)}
            className="rounded bg-[#0052cc] px-4 py-2 text-sm font-medium text-white hover:bg-[#0747a6]"
          >
            Add account
          </button>
        )}
      </div>

      {adding && (
        <div className="mb-6">
          <AddAccountForm
            onDone={() => setAdding(false)}
            onCancel={() => setAdding(false)}
          />
        </div>
      )}

      {accounts.length === 0 && !adding ? (
        <div className="rounded-lg border border-dashed border-[#dfe1e6] px-6 py-12 text-center text-sm text-[#7a869a]">
          No accounts connected yet.
        </div>
      ) : (
        <ul className="space-y-2">
          {accounts.map((a) => {
            const expiry = getExpiryInfo(a);
            const authError = !!authErrors[a.id];
            return (
              <li
                key={a.id}
                className="rounded-lg border border-[#dfe1e6] bg-white p-4"
              >
                <div className="flex items-center gap-3">
                  {a.avatarUrl ? (
                    <img src={a.avatarUrl} alt="" className="h-9 w-9 rounded-full" />
                  ) : (
                    <div className="grid h-9 w-9 place-items-center rounded-full bg-[#0052cc] text-sm font-semibold text-white">
                      {(a.displayName ?? a.name).charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium text-[#172b4d]">
                      {a.name}
                    </div>
                    <div className="truncate text-xs text-[#5e6c84]">
                      {a.email} · {a.baseUrl.replace(/^https?:\/\//, "")}
                    </div>
                  </div>
                  <button
                    onClick={() =>
                      setUpdatingId(updatingId === a.id ? null : a.id)
                    }
                    className="rounded px-3 py-1.5 text-sm font-medium text-[#0052cc] hover:bg-[#e9f2ff]"
                  >
                    Update token
                  </button>
                  <button
                    onClick={() => {
                      if (confirm(`Remove account "${a.name}"?`)) {
                        void removeAccount(a.id);
                        if (updatingId === a.id) setUpdatingId(null);
                      }
                    }}
                    className="rounded px-3 py-1.5 text-sm font-medium text-[#bf2600] hover:bg-[#ffebe6]"
                  >
                    Remove
                  </button>
                </div>

                <div className="mt-2 flex items-center gap-3 pl-12 text-xs">
                  <span className={EXPIRY_STYLES[expiry.level]}>
                    {expiry.level === "none" ? "Token expiry not set" : expiryLabel(expiry)}
                    {expiry.date ? ` · ${expiry.date}` : ""}
                  </span>
                  {authError && (
                    <span className="rounded bg-[#ffebe6] px-1.5 py-0.5 font-semibold text-[#bf2600]">
                      Token rejected — update required
                    </span>
                  )}
                </div>

                {updatingId === a.id && (
                  <div className="mt-3 pl-12">
                    <UpdateTokenForm
                      account={a}
                      onDone={() => setUpdatingId(null)}
                      onCancel={() => setUpdatingId(null)}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
