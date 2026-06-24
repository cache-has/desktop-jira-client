import { Link } from "react-router-dom";
import { useAccounts } from "../store/accounts";
import { getExpiryInfo } from "../lib/tokenExpiry";

/** App-wide banner warning about rejected, expired, or soon-to-expire tokens. */
export function TokenAlertBanner() {
  const accounts = useAccounts((s) => s.accounts);
  const authErrors = useAccounts((s) => s.authErrors);

  const alerts = accounts.flatMap((a) => {
    if (authErrors[a.id])
      return [{ name: a.name, severity: 2, text: "token was rejected" }];
    const info = getExpiryInfo(a);
    if (info.level === "expired")
      return [{ name: a.name, severity: 2, text: "token has expired" }];
    if (info.level === "soon")
      return [
        {
          name: a.name,
          severity: 1,
          text: `token expires in ${info.days} day${info.days === 1 ? "" : "s"}`,
        },
      ];
    return [];
  });

  if (alerts.length === 0) return null;

  const critical = alerts.some((a) => a.severity === 2);
  const first = alerts.sort((a, b) => b.severity - a.severity)[0];
  const extra = alerts.length - 1;

  return (
    <Link
      to="/settings/accounts"
      className={`flex items-center gap-2 px-6 py-2 text-sm font-medium ${
        critical
          ? "bg-[#ffebe6] text-[#bf2600]"
          : "bg-[#fffae6] text-[#974f0c]"
      }`}
    >
      <span>⚠</span>
      <span>
        {first.name}: {first.text}
        {extra > 0
          ? ` (and ${extra} other account${extra === 1 ? "" : "s"})`
          : ""}
        . Click to update.
      </span>
    </Link>
  );
}
