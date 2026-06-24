/**
 * Pragmatic Markdown ↔ ADF conversion. Covers the constructs people actually
 * type in issue descriptions/comments: headings, bold/italic/strike/inline
 * code, links, bullet/ordered lists, blockquotes, fenced code, and rules.
 * Not a full CommonMark implementation — good enough for round-tripping.
 */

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

// --- ADF → Markdown ---------------------------------------------------------

export function adfToMarkdown(doc: unknown): string {
  if (!doc || typeof doc !== "object") return "";
  const node = doc as AdfNode;
  return (node.content ?? [])
    .map((b) => blockToMd(b))
    .join("\n\n")
    .trim();
}

function blockToMd(node: AdfNode): string {
  switch (node.type) {
    case "paragraph":
      return inlineToMd(node.content);
    case "heading": {
      const level = Number(node.attrs?.level ?? 3);
      return `${"#".repeat(level)} ${inlineToMd(node.content)}`;
    }
    case "bulletList":
      return (node.content ?? [])
        .map((li) => `- ${listItemToMd(li)}`)
        .join("\n");
    case "orderedList":
      return (node.content ?? [])
        .map((li, i) => `${i + 1}. ${listItemToMd(li)}`)
        .join("\n");
    case "blockquote":
      return (node.content ?? [])
        .map((b) => `> ${blockToMd(b)}`)
        .join("\n");
    case "codeBlock": {
      const lang = String(node.attrs?.language ?? "");
      return `\`\`\`${lang}\n${plainText(node)}\n\`\`\``;
    }
    case "rule":
      return "---";
    default:
      return inlineToMd(node.content);
  }
}

function listItemToMd(node: AdfNode): string {
  return (node.content ?? [])
    .map((b) => (b.type === "paragraph" ? inlineToMd(b.content) : blockToMd(b)))
    .join(" ");
}

function inlineToMd(nodes?: AdfNode[]): string {
  return (nodes ?? [])
    .map((n) => {
      if (n.type === "hardBreak") return "  \n";
      if (n.type === "mention") return String(n.attrs?.text ?? "");
      if (n.type !== "text") return plainText(n);
      let s = n.text ?? "";
      const has = (t: string) => n.marks?.some((m) => m.type === t);
      if (has("code")) s = `\`${s}\``;
      if (has("strong")) s = `**${s}**`;
      if (has("em")) s = `*${s}*`;
      if (has("strike")) s = `~~${s}~~`;
      const link = n.marks?.find((m) => m.type === "link");
      if (link) s = `[${s}](${String(link.attrs?.href ?? "")})`;
      return s;
    })
    .join("");
}

function plainText(node: AdfNode): string {
  if (node.type === "text") return node.text ?? "";
  return (node.content ?? []).map(plainText).join("");
}

// --- Markdown → ADF ---------------------------------------------------------

export function markdownToAdf(md: string): unknown {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const content: AdfNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (line.trim() === "") {
      i++;
      continue;
    }

    // Fenced code block
    const fence = line.match(/^```(\w*)\s*$/);
    if (fence) {
      const lang = fence[1];
      const body: string[] = [];
      i++;
      while (i < lines.length && !/^```\s*$/.test(lines[i])) {
        body.push(lines[i]);
        i++;
      }
      i++; // skip closing fence
      content.push({
        type: "codeBlock",
        attrs: lang ? { language: lang } : {},
        content: [{ type: "text", text: body.join("\n") }],
      });
      continue;
    }

    // Heading
    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      content.push({
        type: "heading",
        attrs: { level: heading[1].length },
        content: inlineParse(heading[2]),
      });
      i++;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,})\s*$/.test(line)) {
      content.push({ type: "rule" });
      i++;
      continue;
    }

    // Blockquote
    if (/^>\s?/.test(line)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) {
        quoteLines.push(lines[i].replace(/^>\s?/, ""));
        i++;
      }
      content.push({
        type: "blockquote",
        content: [{ type: "paragraph", content: inlineParse(quoteLines.join("\n")) }],
      });
      continue;
    }

    // Bullet list
    if (/^[-*]\s+/.test(line)) {
      const items: AdfNode[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i])) {
        items.push(listItem(lines[i].replace(/^[-*]\s+/, "")));
        i++;
      }
      content.push({ type: "bulletList", content: items });
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(line)) {
      const items: AdfNode[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i])) {
        items.push(listItem(lines[i].replace(/^\d+\.\s+/, "")));
        i++;
      }
      content.push({ type: "orderedList", content: items });
      continue;
    }

    // Paragraph: gather consecutive plain lines.
    const para: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !isBlockStart(lines[i])
    ) {
      para.push(lines[i]);
      i++;
    }
    content.push({ type: "paragraph", content: inlineParseMultiline(para) });
  }

  return {
    type: "doc",
    version: 1,
    content: content.length ? content : [{ type: "paragraph", content: [] }],
  };
}

function isBlockStart(line: string): boolean {
  return (
    /^```/.test(line) ||
    /^#{1,6}\s/.test(line) ||
    /^(-{3,}|\*{3,})\s*$/.test(line) ||
    /^>\s?/.test(line) ||
    /^[-*]\s+/.test(line) ||
    /^\d+\.\s+/.test(line)
  );
}

function listItem(text: string): AdfNode {
  return {
    type: "listItem",
    content: [{ type: "paragraph", content: inlineParse(text) }],
  };
}

function inlineParseMultiline(lines: string[]): AdfNode[] {
  const out: AdfNode[] = [];
  lines.forEach((line, idx) => {
    if (idx > 0) out.push({ type: "hardBreak" });
    out.push(...inlineParse(line));
  });
  return out;
}

const INLINE_RE =
  /(`[^`]+`)|(\*\*[^*]+\*\*)|(~~[^~]+~~)|(\*[^*]+\*)|(\[[^\]]+\]\([^)]+\))/g;

function inlineParse(text: string): AdfNode[] {
  const nodes: AdfNode[] = [];
  let last = 0;
  let m: RegExpExecArray | null;
  INLINE_RE.lastIndex = 0;

  while ((m = INLINE_RE.exec(text))) {
    if (m.index > last) pushText(nodes, text.slice(last, m.index));
    const token = m[0];
    if (m[1]) pushText(nodes, token.slice(1, -1), [{ type: "code" }]);
    else if (m[2]) pushText(nodes, token.slice(2, -2), [{ type: "strong" }]);
    else if (m[3]) pushText(nodes, token.slice(2, -2), [{ type: "strike" }]);
    else if (m[4]) pushText(nodes, token.slice(1, -1), [{ type: "em" }]);
    else if (m[5]) {
      const link = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (link)
        pushText(nodes, link[1], [{ type: "link", attrs: { href: link[2] } }]);
    }
    last = INLINE_RE.lastIndex;
  }
  if (last < text.length) pushText(nodes, text.slice(last));
  return nodes;
}

function pushText(nodes: AdfNode[], text: string, marks?: Mark[]): void {
  if (!text) return;
  nodes.push({ type: "text", text, ...(marks ? { marks } : {}) });
}
