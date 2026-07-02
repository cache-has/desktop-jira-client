import { useQuery } from "@tanstack/react-query";
import { useActiveAccount } from "../../store/accounts";
import * as api from "./api";

/**
 * React Query hooks scoped to the active account. Every query key is prefixed
 * with the account id so switching accounts swaps the cache cleanly.
 */

export function useProjects(query?: string) {
  const account = useActiveAccount();
  return useQuery({
    queryKey: ["projects", account?.id, query ?? ""],
    enabled: !!account,
    queryFn: () => api.getProjects(account!, query),
  });
}

export function useBoards() {
  const account = useActiveAccount();
  return useQuery({
    queryKey: ["boards", account?.id],
    enabled: !!account,
    queryFn: () => api.getBoards(account!),
  });
}

export function useBoardConfiguration(boardId: number | undefined) {
  const account = useActiveAccount();
  return useQuery({
    queryKey: ["board-config", account?.id, boardId],
    enabled: !!account && boardId != null,
    queryFn: () => api.getBoardConfiguration(account!, boardId!),
  });
}

export function useBoardIssues(boardId: number | undefined) {
  const account = useActiveAccount();
  return useQuery({
    queryKey: ["board-issues", account?.id, boardId],
    enabled: !!account && boardId != null,
    queryFn: () => api.getBoardIssues(account!, boardId!),
  });
}

export function useBacklogIssues(boardId: number | undefined) {
  const account = useActiveAccount();
  return useQuery({
    queryKey: ["backlog", account?.id, boardId],
    enabled: !!account && boardId != null,
    queryFn: () => api.getBacklogIssues(account!, boardId!),
  });
}

export function useSprints(boardId: number | undefined) {
  const account = useActiveAccount();
  return useQuery({
    queryKey: ["sprints", account?.id, boardId],
    enabled: !!account && boardId != null,
    queryFn: () => api.getSprints(account!, boardId!),
  });
}

export function useSprintIssues(
  boardId: number | undefined,
  sprintId: number | undefined,
) {
  const account = useActiveAccount();
  return useQuery({
    queryKey: ["sprint-issues", account?.id, boardId, sprintId],
    enabled: !!account && boardId != null && sprintId != null,
    queryFn: () => api.getSprintIssues(account!, boardId!, sprintId!),
  });
}

export function useIssue(issueKey: string | undefined) {
  const account = useActiveAccount();
  return useQuery({
    queryKey: ["issue", account?.id, issueKey],
    enabled: !!account && !!issueKey,
    queryFn: () => api.getIssue(account!, issueKey!),
  });
}

export function useIssueChangelog(issueKey: string | undefined) {
  const account = useActiveAccount();
  return useQuery({
    queryKey: ["changelog", account?.id, issueKey],
    enabled: !!account && !!issueKey,
    staleTime: 60_000,
    queryFn: () => api.getIssueChangelog(account!, issueKey!),
  });
}

export function useTransitions(issueKey: string | undefined) {
  const account = useActiveAccount();
  return useQuery({
    queryKey: ["transitions", account?.id, issueKey],
    enabled: !!account && !!issueKey,
    queryFn: () => api.getTransitions(account!, issueKey!),
  });
}

export function useComments(issueKey: string | undefined) {
  const account = useActiveAccount();
  return useQuery({
    queryKey: ["comments", account?.id, issueKey],
    enabled: !!account && !!issueKey,
    queryFn: () => api.getComments(account!, issueKey!),
  });
}

export function useProjectIssueTypes(projectKeyOrId: string | undefined) {
  const account = useActiveAccount();
  return useQuery({
    queryKey: ["issue-types", account?.id, projectKeyOrId],
    enabled: !!account && !!projectKeyOrId,
    queryFn: () => api.getProjectIssueTypes(account!, projectKeyOrId!),
  });
}

export function usePriorities() {
  const account = useActiveAccount();
  return useQuery({
    queryKey: ["priorities", account?.id],
    enabled: !!account,
    staleTime: 5 * 60_000,
    queryFn: () => api.getPriorities(account!),
  });
}

export function useFavouriteFilters() {
  const account = useActiveAccount();
  return useQuery({
    queryKey: ["filters", account?.id],
    enabled: !!account,
    staleTime: 5 * 60_000,
    queryFn: () => api.getFavouriteFilters(account!),
  });
}

export function useJqlSearch(jql: string, enabled: boolean) {
  const account = useActiveAccount();
  return useQuery({
    queryKey: ["search", account?.id, jql],
    enabled: !!account && enabled,
    queryFn: () => api.searchJql(account!, jql),
  });
}
