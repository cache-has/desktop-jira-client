import { useQueries } from "@tanstack/react-query";
import { useActiveAccount } from "../../store/accounts";
import * as api from "../jira/api";
import type { Issue } from "../../types/jira";
import type { DerivedSchedule } from "../../types/timeline";
import { deriveSchedule } from "./derive";

export interface SchedulesResult {
  byKey: Record<string, DerivedSchedule>;
  loading: boolean;
}

/**
 * Fetch each issue's changelog (shared cache with useIssueChangelog) and derive
 * its actual schedule. Keyed by issue key.
 */
export function useDerivedSchedules(issues: Issue[]): SchedulesResult {
  const account = useActiveAccount();
  const queries = useQueries({
    queries: issues.map((issue) => ({
      queryKey: ["changelog", account?.id, issue.key],
      enabled: !!account,
      staleTime: 60_000,
      queryFn: () => api.getIssueChangelog(account!, issue.key),
    })),
  });

  const byKey: Record<string, DerivedSchedule> = {};
  let loading = false;
  issues.forEach((issue, i) => {
    const q = queries[i];
    if (q?.data) {
      const createdRaw = issue.fields.created;
      const createdMs = createdRaw ? Date.parse(createdRaw) : undefined;
      byKey[issue.key] = deriveSchedule(
        q.data,
        Number.isFinite(createdMs) ? createdMs : undefined,
        issue.fields.status?.name,
      );
    } else if (q?.isLoading) {
      loading = true;
    }
  });

  return { byKey, loading };
}

export interface LinkedExtra {
  summary: string;
  schedule?: DerivedSchedule;
}

/**
 * Supplemental data for linked issue keys that aren't in the current board's
 * pull (e.g. tickets on another board). Fetches issue detail + changelog so
 * cross-board linked tasks still render their actual bars. Pass [] when none.
 */
export function useLinkedExtras(keys: string[]): Record<string, LinkedExtra> {
  const account = useActiveAccount();
  const issueQueries = useQueries({
    queries: keys.map((key) => ({
      queryKey: ["issue", account?.id, key],
      enabled: !!account,
      queryFn: () => api.getIssue(account!, key),
    })),
  });
  const changelogQueries = useQueries({
    queries: keys.map((key) => ({
      queryKey: ["changelog", account?.id, key],
      enabled: !!account,
      staleTime: 60_000,
      queryFn: () => api.getIssueChangelog(account!, key),
    })),
  });

  const byKey: Record<string, LinkedExtra> = {};
  keys.forEach((key, i) => {
    const issue = issueQueries[i]?.data;
    if (!issue) return;
    const cl = changelogQueries[i]?.data;
    const createdMs = issue.fields.created ? Date.parse(issue.fields.created) : undefined;
    byKey[key] = {
      summary: issue.fields.summary ?? "",
      schedule: cl
        ? deriveSchedule(cl, Number.isFinite(createdMs) ? createdMs : undefined, issue.fields.status?.name)
        : undefined,
    };
  });
  return byKey;
}
