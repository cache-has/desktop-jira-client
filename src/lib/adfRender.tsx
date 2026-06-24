import React from "react";

/** Renders an Atlassian Document Format tree to React elements for rich
 *  display of descriptions and comments. Covers the common node/mark set;
 *  unknown nodes fall back to rendering their children. */

interface Mark {
  type: string;
  attrs?: Record<string, unknown>;
}

interface AdfNode {
  type?: string;
  text?: string;
  content?: AdfNode[];
  attrs?: Record<string, unknown>;
  marks?: Mark[];
}

export function AdfRenderer({ doc }: { doc: unknown }) {
  if (!doc || typeof doc !== "object") return null;
  const node = doc as AdfNode;
  return <>{renderNodes(node.content)}</>;
}

function renderNodes(nodes?: AdfNode[]): React.ReactNode {
  return nodes?.map((n, i) => <RenderNode key={i} node={n} />);
}

function RenderNode({ node }: { node: AdfNode }): React.ReactElement | null {
  switch (node.type) {
    case "paragraph":
      return <p className="mb-2 last:mb-0">{renderNodes(node.content)}</p>;
    case "heading": {
      const level = Number(node.attrs?.level ?? 3);
      const Tag = (`h${Math.min(Math.max(level, 1), 6)}`) as keyof React.JSX.IntrinsicElements;
      const sizes: Record<number, string> = {
        1: "text-xl",
        2: "text-lg",
        3: "text-base",
        4: "text-sm",
        5: "text-sm",
        6: "text-xs",
      };
      return (
        <Tag className={`mb-2 font-semibold text-[#172b4d] ${sizes[level] ?? "text-base"}`}>
          {renderNodes(node.content)}
        </Tag>
      );
    }
    case "bulletList":
      return (
        <ul className="mb-2 ml-5 list-disc space-y-0.5">
          {renderNodes(node.content)}
        </ul>
      );
    case "orderedList":
      return (
        <ol className="mb-2 ml-5 list-decimal space-y-0.5">
          {renderNodes(node.content)}
        </ol>
      );
    case "listItem":
      return <li>{renderNodes(node.content)}</li>;
    case "blockquote":
      return (
        <blockquote className="mb-2 border-l-2 border-[#dfe1e6] pl-3 text-[#5e6c84]">
          {renderNodes(node.content)}
        </blockquote>
      );
    case "codeBlock":
      return (
        <pre className="mb-2 overflow-x-auto rounded bg-[#f4f5f7] p-2 text-xs">
          <code>{plainText(node)}</code>
        </pre>
      );
    case "rule":
      return <hr className="my-3 border-[#dfe1e6]" />;
    case "hardBreak":
      return <br />;
    case "text":
      return <Text node={node} />;
    case "mention":
      return (
        <span className="rounded bg-[#e9f2ff] px-1 text-[#0052cc]">
          {String(node.attrs?.text ?? "@mention")}
        </span>
      );
    case "emoji":
      return <span>{String(node.attrs?.text ?? "")}</span>;
    case "inlineCard": {
      const url = String(node.attrs?.url ?? "");
      return (
        <a href={url} className="text-[#0052cc] underline">
          {url}
        </a>
      );
    }
    default:
      // Unknown node — render children if any.
      return node.content ? <>{renderNodes(node.content)}</> : null;
  }
}

function Text({ node }: { node: AdfNode }): React.ReactElement {
  let el: React.ReactNode = node.text ?? "";
  for (const mark of node.marks ?? []) {
    el = applyMark(mark, el);
  }
  return <>{el}</>;
}

function applyMark(mark: Mark, child: React.ReactNode): React.ReactNode {
  switch (mark.type) {
    case "strong":
      return <strong>{child}</strong>;
    case "em":
      return <em>{child}</em>;
    case "code":
      return (
        <code className="rounded bg-[#f4f5f7] px-1 text-[0.85em]">{child}</code>
      );
    case "strike":
      return <s>{child}</s>;
    case "underline":
      return <u>{child}</u>;
    case "link":
      return (
        <a
          href={String(mark.attrs?.href ?? "")}
          className="text-[#0052cc] underline"
        >
          {child}
        </a>
      );
    default:
      return child;
  }
}

function plainText(node: AdfNode): string {
  if (node.type === "text") return node.text ?? "";
  return (node.content ?? []).map(plainText).join("");
}
