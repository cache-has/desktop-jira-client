import { Link } from "react-router-dom";
import { useAccounts, useActiveAccount } from "../../store/accounts";

export function HomePage() {
  const accounts = useAccounts((s) => s.accounts);
  const active = useActiveAccount();

  if (accounts.length === 0) {
    return (
      <div className="grid h-full place-items-center px-8">
        <div className="max-w-md text-center">
          <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-xl bg-[#0052cc] text-2xl font-bold text-white">
            J
          </div>
          <h1 className="mb-2 text-2xl font-semibold text-[#172b4d]">
            Welcome to Jira Desktop
          </h1>
          <p className="mb-6 text-sm text-[#5e6c84]">
            Connect a Jira Cloud account to start navigating boards and issues.
          </p>
          <Link
            to="/settings/accounts"
            className="inline-block rounded bg-[#0052cc] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#0747a6]"
          >
            Connect an account
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="px-8 py-8">
      <h1 className="mb-1 text-xl font-semibold text-[#172b4d]">
        {active?.displayName
          ? `Welcome back, ${active.displayName.split(" ")[0]}`
          : "Home"}
      </h1>
      <p className="text-sm text-[#5e6c84]">
        Connected to {active?.baseUrl.replace(/^https?:\/\//, "")}. Boards and
        backlog navigation are coming next.
      </p>
    </div>
  );
}
