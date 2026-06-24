import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useActiveAccount } from "../../store/accounts";
import * as api from "./api";
import { uploadAttachments } from "./client";
import type { CreateIssueInput } from "./api";

/** Query keys whose data may change after any issue write. */
const ISSUE_LIST_KEYS = [
  "board-issues",
  "backlog",
  "sprint-issues",
  "search",
] as const;

function useIssueInvalidator() {
  const qc = useQueryClient();
  return (issueKey?: string) => {
    ISSUE_LIST_KEYS.forEach((key) =>
      qc.invalidateQueries({ queryKey: [key] }),
    );
    if (issueKey) {
      qc.invalidateQueries({ queryKey: ["issue"] });
      qc.invalidateQueries({ queryKey: ["transitions"] });
      qc.invalidateQueries({ queryKey: ["comments"] });
    }
  };
}

export function useCreateIssue() {
  const account = useActiveAccount();
  const invalidate = useIssueInvalidator();
  return useMutation({
    mutationFn: (input: CreateIssueInput) => api.createIssue(account!, input),
    onSuccess: () => invalidate(),
  });
}

export function useTransitionIssue() {
  const account = useActiveAccount();
  const invalidate = useIssueInvalidator();
  return useMutation({
    mutationFn: (vars: {
      issueKey: string;
      transitionId: string;
      payload?: api.TransitionPayload;
    }) =>
      api.transitionIssue(
        account!,
        vars.issueKey,
        vars.transitionId,
        vars.payload,
      ),
    onSuccess: (_d, vars) => invalidate(vars.issueKey),
  });
}

export function useUpdateIssueFields() {
  const account = useActiveAccount();
  const invalidate = useIssueInvalidator();
  return useMutation({
    mutationFn: (vars: { issueKey: string; fields: Record<string, unknown> }) =>
      api.updateIssueFields(account!, vars.issueKey, vars.fields),
    onSuccess: (_d, vars) => invalidate(vars.issueKey),
  });
}

export function useAssignIssue() {
  const account = useActiveAccount();
  const invalidate = useIssueInvalidator();
  return useMutation({
    mutationFn: (vars: { issueKey: string; accountId: string | null }) =>
      api.assignIssue(account!, vars.issueKey, vars.accountId),
    onSuccess: (_d, vars) => invalidate(vars.issueKey),
  });
}

/** Invalidate the agile lists affected by moving issues between sprint/backlog. */
function useAgileInvalidator() {
  const qc = useQueryClient();
  return () => {
    ["backlog", "sprints", "sprint-issues", "board-issues"].forEach((key) =>
      qc.invalidateQueries({ queryKey: [key] }),
    );
  };
}

export function useMoveToSprint() {
  const account = useActiveAccount();
  const invalidate = useAgileInvalidator();
  return useMutation({
    mutationFn: (vars: { sprintId: number; issueKeys: string[] }) =>
      api.moveIssuesToSprint(account!, vars.sprintId, vars.issueKeys),
    onSuccess: () => invalidate(),
  });
}

export function useMoveToBacklog() {
  const account = useActiveAccount();
  const invalidate = useAgileInvalidator();
  return useMutation({
    mutationFn: (vars: { issueKeys: string[] }) =>
      api.moveIssuesToBacklog(account!, vars.issueKeys),
    onSuccess: () => invalidate(),
  });
}

export function useUploadAttachments() {
  const account = useActiveAccount();
  const invalidate = useIssueInvalidator();
  return useMutation({
    mutationFn: (vars: { issueKey: string; paths: string[] }) =>
      uploadAttachments(account!, vars.issueKey, vars.paths),
    onSuccess: (_d, vars) => invalidate(vars.issueKey),
  });
}

export function useAddComment() {
  const account = useActiveAccount();
  const invalidate = useIssueInvalidator();
  return useMutation({
    mutationFn: (vars: { issueKey: string; text: string }) =>
      api.addComment(account!, vars.issueKey, vars.text),
    onSuccess: (_d, vars) => invalidate(vars.issueKey),
  });
}
