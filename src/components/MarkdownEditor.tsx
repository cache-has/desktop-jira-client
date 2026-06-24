import { useState } from "react";
import { AdfRenderer } from "../lib/adfRender";
import { markdownToAdf } from "../lib/markdown";

interface Props {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  rows?: number;
  autoFocus?: boolean;
}

/** Markdown textarea with a live Preview tab (rendered via Markdown→ADF). */
export function MarkdownEditor({
  value,
  onChange,
  placeholder,
  rows = 6,
  autoFocus,
}: Props) {
  const [tab, setTab] = useState<"write" | "preview">("write");

  return (
    <div className="overflow-hidden rounded border border-[#dfe1e6] focus-within:border-[#4c9aff]">
      <div className="flex items-center gap-1 border-b border-[#dfe1e6] bg-[#f4f5f7] px-1">
        <Tab active={tab === "write"} onClick={() => setTab("write")}>
          Write
        </Tab>
        <Tab active={tab === "preview"} onClick={() => setTab("preview")}>
          Preview
        </Tab>
        <span className="ml-auto pr-2 text-[11px] text-[#7a869a]">
          Markdown supported
        </span>
      </div>

      {tab === "write" ? (
        <textarea
          autoFocus={autoFocus}
          value={value}
          rows={rows}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="block w-full resize-y px-3 py-2 text-sm text-[#172b4d] outline-none"
        />
      ) : (
        <div className="min-h-[6rem] px-3 py-2 text-sm text-[#172b4d]">
          {value.trim() ? (
            <AdfRenderer doc={markdownToAdf(value)} />
          ) : (
            <span className="italic text-[#7a869a]">Nothing to preview.</span>
          )}
        </div>
      )}
    </div>
  );
}

function Tab({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`px-3 py-1.5 text-xs font-medium ${
        active
          ? "border-b-2 border-[#0052cc] text-[#0052cc]"
          : "text-[#5e6c84] hover:text-[#172b4d]"
      }`}
    >
      {children}
    </button>
  );
}
