import { useCallback } from "react";
import { useSearchParams } from "react-router-dom";

/**
 * The currently open issue is tracked in the URL (`?issue=KEY`) so the detail
 * drawer works from any page and survives navigation within the app.
 */
export function useSelectedIssue() {
  const [params, setParams] = useSearchParams();
  const issueKey = params.get("issue") ?? undefined;

  const openIssue = useCallback(
    (key: string) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set("issue", key);
          return next;
        },
        { replace: false },
      );
    },
    [setParams],
  );

  const closeIssue = useCallback(() => {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("issue");
        return next;
      },
      { replace: false },
    );
  }, [setParams]);

  return { issueKey, openIssue, closeIssue };
}
