import type { JiraUser } from "../../types/jira";

interface Props {
  user?: JiraUser | null;
  size?: number;
  title?: string;
}

/** Round user avatar; falls back to an initial when no image/user is present. */
export function Avatar({ user, size = 24, title }: Props) {
  const dimension = { width: size, height: size };
  const url = user?.avatarUrls?.["24x24"] ?? user?.avatarUrls?.["32x32"];
  const label = title ?? user?.displayName ?? "Unassigned";

  if (url) {
    return (
      <img
        src={url}
        alt={label}
        title={label}
        style={dimension}
        className="rounded-full bg-[#dfe1e6] object-cover"
      />
    );
  }
  return (
    <div
      style={{ ...dimension, fontSize: size * 0.45 }}
      title={label}
      className="grid place-items-center rounded-full bg-[#dfe1e6] font-semibold text-[#5e6c84]"
    >
      {user?.displayName?.charAt(0).toUpperCase() ?? "?"}
    </div>
  );
}
