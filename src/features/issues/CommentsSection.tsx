import { useState } from "react";
import { useComments } from "../../lib/jira/hooks";
import { useAddComment } from "../../lib/jira/mutations";
import { Avatar } from "../../components/ui/Avatar";
import { AdfRenderer } from "../../lib/adfRender";
import { MarkdownEditor } from "../../components/MarkdownEditor";

export function CommentsSection({ issueKey }: { issueKey: string }) {
  const comments = useComments(issueKey);
  const add = useAddComment();
  const [text, setText] = useState("");

  async function submit() {
    const value = text.trim();
    if (!value) return;
    await add.mutateAsync({ issueKey, text: value });
    setText("");
  }

  return (
    <div>
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-[#5e6c84]">
        Comments
      </h3>

      <div className="space-y-3">
        {comments.isLoading ? (
          <p className="text-sm text-[#7a869a]">Loading comments…</p>
        ) : (
          comments.data?.map((c) => (
            <div key={c.id} className="flex gap-2">
              <Avatar user={c.author} size={28} />
              <div className="min-w-0 flex-1">
                <div className="text-xs text-[#5e6c84]">
                  <span className="font-medium text-[#172b4d]">
                    {c.author?.displayName ?? "Unknown"}
                  </span>
                  {c.created && (
                    <span> · {new Date(c.created).toLocaleString()}</span>
                  )}
                </div>
                <div className="text-sm text-[#172b4d]">
                  <AdfRenderer doc={c.body} />
                </div>
              </div>
            </div>
          ))
        )}
        {comments.data?.length === 0 && (
          <p className="text-sm italic text-[#7a869a]">No comments yet.</p>
        )}
      </div>

      <div className="mt-3">
        <MarkdownEditor
          value={text}
          onChange={setText}
          placeholder="Add a comment…"
          rows={3}
        />
        <div className="mt-1 flex justify-end">
          <button
            onClick={submit}
            disabled={!text.trim() || add.isPending}
            className="rounded bg-[#0052cc] px-3 py-1.5 text-sm font-medium text-white hover:bg-[#0747a6] disabled:opacity-50"
          >
            {add.isPending ? "Saving…" : "Comment"}
          </button>
        </div>
        {add.isError && (
          <p className="mt-1 text-xs text-[#bf2600]">
            {(add.error as Error).message}
          </p>
        )}
      </div>
    </div>
  );
}
