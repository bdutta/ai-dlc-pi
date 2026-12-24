// Minimal CommonMark/GFM renderer implementing the Bun.markdown callback API
// subset used by vendored AI-DLC tools. Node has no built-in markdown renderer;
// this module keeps output deterministic and testable against Bun reference
// fixtures (see tests/differential).

export interface MarkdownOptions {
  tasklists?: boolean;
}

type RenderCallbacks = Record<string, (...args: any[]) => string>;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeAttr(value: string): string {
  return escapeHtml(value);
}

interface ParseResult {
  blocks: BlockNode[];
}

type BlockNode =
  | { kind: "heading"; level: number; text: string }
  | { kind: "paragraph"; text: string }
  | { kind: "code"; language: string; text: string }
  | { kind: "hr" }
  | { kind: "html"; text: string }
  | { kind: "blockquote"; children: BlockNode[] }
  | { kind: "list"; ordered: boolean; start?: number; items: BlockNode[][]; tight: boolean }
  | { kind: "table"; head: string[][]; rows: string[][] };

const HTML_BLOCK_TAGS = new Set([
  "address", "article", "aside", "base", "basefont", "blockquote", "body", "caption", "center",
  "col", "colgroup", "dd", "details", "dialog", "dir", "div", "dl", "dt", "fieldset",
  "figcaption", "figure", "footer", "form", "frame", "frameset", "h1", "h2", "h3", "h4",
  "h5", "h6", "head", "header", "hr", "html", "iframe", "legend", "li", "link", "main",
  "menu", "menuitem", "nav", "noframes", "ol", "optgroup", "option", "p", "param", "search",
  "section", "summary", "table", "tbody", "td", "tfoot", "th", "thead", "title", "tr",
  "track", "ul",
]);

const RAW_HTML_TAG = /^<(?:[A-Za-z][A-Za-z0-9-]*(?:\s+[A-Za-z_:][A-Za-z0-9_.:-]*(?:\s*=\s*(?:[^\s"'=<>`]+|'[^']*'|"[^"]*"))?)*\s*\/?>|\/[A-Za-z][A-Za-z0-9-]*\s*>|!--(?:-?>|[\s\S]*?-->)|\?[\s\S]*?\?>|![A-Za-z][^>]*>|!\[CDATA\[[\s\S]*?\]\]>)/;

function isBlank(line: string): boolean {
  return /^[ \t]*$/.test(line);
}

function isFenceStart(line: string): RegExpExecArray | null {
  return /^( {0,3})(`{3,}|~{3,})([^\n]*)$/.exec(line);
}

function isAtxHeading(line: string): { level: number; text: string } | null {
  const m = /^( {0,3})(#{1,6})(?:[ \t]+(.*?))?[ \t]*$/.exec(line);
  if (!m) return null;
  let text = m[3] ?? "";
  text = text.replace(/[ \t]+#+[ \t]*$/, "").replace(/^[ \t]+|[ \t]+$/g, "");
  return { level: m[2].length, text };
}

function isThematicBreak(line: string): boolean {
  return /^( {0,3})((\*[ \t]*){3,}|(-[ \t]*){3,}|(_[ \t]*){3,})$/.test(line);
}

function htmlBlockStart(line: string): { kind: number; end?: RegExp } | null {
  const trimmed = line.replace(/^ {0,3}/, "");
  if (/^<(?:script|pre|style|textarea)(?:[\t >]|$)/i.test(trimmed)) return { kind: 1, end: /<\/(?:script|pre|style|textarea)>/i };
  if (trimmed.startsWith("<!--")) return { kind: 2, end: /-->/ };
  if (trimmed.startsWith("<?")) return { kind: 3, end: /\?>/ };
  if (/^<![A-Za-z]/.test(trimmed)) return { kind: 4, end: />/ };
  if (trimmed.startsWith("<![CDATA[")) return { kind: 5, end: /\]\]>/ };
  const tag = /^<\/?([A-Za-z][A-Za-z0-9-]*)(?:[\t >/]|$)/.exec(trimmed);
  if (tag && HTML_BLOCK_TAGS.has(tag[1].toLowerCase())) return { kind: 6 };
  if (/^<\/?[A-Za-z][A-Za-z0-9-]*(?:\s+[A-Za-z_:][A-Za-z0-9_.:-]*(?:\s*=\s*(?:[^\s"'=<>`]+|'[^']*'|"[^"]*"))?)*\s*\/?>[ \t]*$/.test(trimmed)) {
    return { kind: 7 };
  }
  return null;
}

function listMarker(line: string): { ordered: boolean; start?: number; marker: string; content: string; indent: number } | null {
  const m = /^( {0,3})([-*+]|(\d{1,9})([.)]))(?:[ \t]+(.*)|[ \t]*)$/.exec(line);
  if (!m) return null;
  const ordered = typeof m[3] === "string";
  const content = m[5] ?? "";
  return {
    ordered,
    ...(ordered ? { start: Number(m[3]) } : {}),
    marker: m[2],
    content,
    indent: m[0].length - content.length,
  };
}

function splitTableRow(line: string): string[] {
  let s = line.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|")) s = s.slice(0, -1);
  const cells: string[] = [];
  let current = "";
  let escaped = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (escaped) { current += ch; escaped = false; continue; }
    if (ch === "\\") { current += ch; escaped = true; continue; }
    if (ch === "|") { cells.push(current.trim()); current = ""; continue; }
    current += ch;
  }
  cells.push(current.trim());
  return cells;
}

function isTableDelimiter(line: string): boolean {
  if (!line.includes("|") && !line.includes("-")) return false;
  const cells = splitTableRow(line);
  if (cells.length === 0) return false;
  return cells.every((cell) => /^:?-{1,}:?$/.test(cell.trim()));
}

function startsBlock(line: string): boolean {
  return isBlank(line) || isFenceStart(line) !== null || isAtxHeading(line) !== null ||
    isThematicBreak(line) || htmlBlockStart(line) !== null || /^ {0,3}>/.test(line) ||
    listMarker(line) !== null;
}

function parseBlocks(lines: string[]): BlockNode[] {
  const blocks: BlockNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (isBlank(line)) { i++; continue; }

    const fence = isFenceStart(line);
    if (fence) {
      const fenceChar = fence[2][0];
      const fenceLen = fence[2].length;
      const language = fence[3].trim().split(/\s+/)[0] ?? "";
      const info = fence[3].trim();
      const content: string[] = [];
      i++;
      while (i < lines.length) {
        const close = new RegExp(`^ {0,3}${fenceChar === "`" ? "`" : "~"}{${fenceLen},}[ \\t]*$`);
        if (close.test(lines[i])) { i++; break; }
        content.push(lines[i]);
        i++;
      }
      blocks.push({ kind: "code", language: language || (info ? language : ""), text: content.join("\n") + (content.length ? "\n" : "") });
      continue;
    }

    const heading = isAtxHeading(line);
    if (heading) {
      blocks.push({ kind: "heading", level: heading.level, text: heading.text });
      i++;
      continue;
    }

    if (isThematicBreak(line)) {
      blocks.push({ kind: "hr" });
      i++;
      continue;
    }

    const html = htmlBlockStart(line);
    if (html) {
      const htmlLines: string[] = [line];
      i++;
      if (html.kind === 6 || html.kind === 7) {
        while (i < lines.length && !isBlank(lines[i])) { htmlLines.push(lines[i]); i++; }
      } else {
        const endRe = html.end!;
        if (!endRe.test(line)) {
          while (i < lines.length) {
            htmlLines.push(lines[i]);
            if (endRe.test(lines[i])) { i++; break; }
            i++;
          }
        }
      }
      blocks.push({ kind: "html", text: htmlLines.join("\n") });
      continue;
    }

    if (/^ {0,3}>/.test(line)) {
      const quoteLines: string[] = [];
      while (i < lines.length && (/^ {0,3}>/.test(lines[i]) || (!isBlank(lines[i]) && !startsBlock(lines[i])))) {
        quoteLines.push(lines[i].replace(/^ {0,3}> ?/, ""));
        i++;
      }
      blocks.push({ kind: "blockquote", children: parseBlocks(quoteLines) });
      continue;
    }

    const lm = listMarker(line);
    if (lm) {
      const ordered = lm.ordered;
      const start = lm.start;
      const items: BlockNode[][] = [];
      let tight = true;
      while (i < lines.length) {
        const cur = listMarker(lines[i]);
        if (!cur || cur.ordered !== ordered) break;
        const itemLines: string[] = [cur.content];
        i++;
        while (i < lines.length) {
          const nextLine = lines[i];
          if (isBlank(nextLine)) break;
          const nextMarker = listMarker(nextLine);
          if (nextMarker && nextMarker.ordered === ordered) break;
          if (/^ {2,}/.test(nextLine)) {
            itemLines.push(nextLine.replace(/^ {2,4}/, ""));
            i++;
          } else if (!startsBlock(nextLine)) {
            itemLines.push(nextLine);
            i++;
          } else break;
        }
        items.push(parseBlocks(itemLines));
        while (i < lines.length && isBlank(lines[i])) {
          // A blank line followed by another item of the same list continues it.
          const look = listMarker(lines[i + 1] ?? "");
          if (look && look.ordered === ordered) { tight = false; i++; break; }
          break;
        }
      }
      blocks.push({ kind: "list", ordered, ...(start !== undefined ? { start } : {}), items, tight });
      continue;
    }

    // Table: header line + delimiter line
    if (line.includes("|") && i + 1 < lines.length && isTableDelimiter(lines[i + 1])) {
      const head = [splitTableRow(line)];
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && !isBlank(lines[i]) && lines[i].includes("|") && !startsBlock(lines[i])) {
        rows.push(splitTableRow(lines[i]));
        i++;
      }
      blocks.push({ kind: "table", head, rows });
      continue;
    }

    // Paragraph (with setext heading support)
    const paraLines: string[] = [line];
    i++;
    let setext: number | null = null;
    while (i < lines.length && !isBlank(lines[i])) {
      if (/^ {0,3}=+[ \t]*$/.test(lines[i])) { setext = 1; i++; break; }
      if (/^ {0,3}-+[ \t]*$/.test(lines[i]) && paraLines.length > 0) { setext = 2; i++; break; }
      if (startsBlock(lines[i])) break;
      paraLines.push(lines[i]);
      i++;
    }
    const text = paraLines.join("\n");
    if (setext) blocks.push({ kind: "heading", level: setext, text });
    else blocks.push({ kind: "paragraph", text });
  }
  return blocks;
}

function inlineHtml(callbacks: RenderCallbacks, text: string, escape = false): string {
  let out = "";
  let i = 0;
  const textOut = (s: string): string => {
    if (s === "") return "";
    return typeof callbacks.text === "function" ? callbacks.text(s) : (escape ? escapeHtml(s) : s);
  };
  const emitTextRun = (s: string): void => {
    if (s === "") return;
    // Split inline raw HTML tags into their own text-callback chunks, matching
    // Bun.markdown's inline HTML delivery.
    let last = 0;
    for (let idx = 0; idx < s.length; idx++) {
      if (s[idx] !== "<") continue;
      const rest = s.slice(idx);
      if (/^<!--/.test(rest)) {
        const end = s.indexOf("-->", idx + 4);
        if (end >= 0) {
          if (idx > last) out += textOut(s.slice(last, idx));
          const chunk = s.slice(idx, end + 3);
          out += escape ? chunk : textOut(chunk);
          idx = end + 2; last = end + 3; continue;
        }
      }
      const m = RAW_HTML_TAG.exec(rest);
      if (m) {
        if (idx > last) out += textOut(s.slice(last, idx));
        out += escape ? m[0] : textOut(m[0]);
        idx += m[0].length - 1; last = idx + 1;
      }
    }
    if (last < s.length) out += textOut(s.slice(last));
  };

  let buf = "";
  const flushBuf = (): void => { if (buf) { emitTextRun(buf); buf = ""; } };

  while (i < text.length) {
    const ch = text[i];
    if (ch === "\n") {
      flushBuf();
      out += "\n";
      i++;
      continue;
    }
    if (ch === "\\" && i + 1 < text.length) {
      buf += text[i + 1];
      i += 2;
      continue;
    }
    if (ch === "`") {
      let ticks = 0;
      while (text[i + ticks] === "`") ticks++;
      const close = text.indexOf("`".repeat(ticks), i + ticks);
      if (close >= 0) {
        flushBuf();
        let code = text.slice(i + ticks, close);
        if (code.startsWith(" ") && code.endsWith(" ") && code.trim() !== "") code = code.slice(1, -1);
        const codeChildren = typeof callbacks.text === "function" ? callbacks.text(code) : (escape ? escapeHtml(code) : code);
        out += typeof callbacks.codespan === "function" ? callbacks.codespan(codeChildren) : (escape ? `<code>${escapeHtml(code)}</code>` : code);
        i = close + ticks;
        continue;
      }
    }
    if (ch === "!" && text[i + 1] === "[") {
      const close = findClosingBracket(text, i + 1);
      if (close >= 0 && text[close + 1] === "(") {
        const end = text.indexOf(")", close + 2);
        if (end >= 0) {
          const rawDest = text.slice(close + 2, end).trim();
          const { href, title } = parseDestination(rawDest);
          const alt = text.slice(i + 2, close);
          flushBuf();
          const children = inlineHtml(callbacks, alt, escape);
          out += typeof callbacks.image === "function"
            ? callbacks.image(children, { src: href, title })
            : (escape ? `<img src="${escapeAttr(href)}" alt="${escapeAttr(alt)}"${title ? ` title="${escapeAttr(title)}"` : ""} />` : "");
          i = end + 1;
          continue;
        }
      }
    }
    if (ch === "[") {
      const close = findClosingBracket(text, i);
      if (close >= 0 && text[close + 1] === "(") {
        const end = text.indexOf(")", close + 2);
        if (end >= 0) {
          const rawDest = text.slice(close + 2, end).trim();
          const { href, title } = parseDestination(rawDest);
          const label = text.slice(i + 1, close);
          flushBuf();
          const children = inlineHtml(callbacks, label, escape);
          out += typeof callbacks.link === "function"
            ? callbacks.link(children, { href, title })
            : (escape ? `<a href="${escapeAttr(href)}"${title ? ` title="${escapeAttr(title)}"` : ""}>${children}</a>` : "");
          i = end + 1;
          continue;
        }
      }
    }
    if ((ch === "*" || ch === "_") && text[i + 1] === ch) {
      const delim = ch + ch;
      const close = text.indexOf(delim, i + 2);
      if (close > i + 2) {
        flushBuf();
        const inner = inlineHtml(callbacks, text.slice(i + 2, close), escape);
        out += typeof callbacks.strong === "function"
          ? callbacks.strong(inner)
          : (escape ? `<strong>${inner}</strong>` : inner);
        i = close + 2;
        continue;
      }
    }
    if (ch === "~" && text[i + 1] === "~") {
      const close = text.indexOf("~~", i + 2);
      if (close > i + 2) {
        flushBuf();
        const inner = inlineHtml(callbacks, text.slice(i + 2, close), escape);
        out += typeof callbacks.strikethrough === "function"
          ? callbacks.strikethrough(inner)
          : (escape ? `<del>${inner}</del>` : inner);
        i = close + 2;
        continue;
      }
    }
    if (ch === "*" || ch === "_") {
      const close = text.indexOf(ch, i + 1);
      if (close > i + 1 && !/\s/.test(text[i + 1]) && !/\s/.test(text[close - 1])) {
        flushBuf();
        const inner = inlineHtml(callbacks, text.slice(i + 1, close), escape);
        out += typeof callbacks.emphasis === "function"
          ? callbacks.emphasis(inner)
          : (escape ? `<em>${inner}</em>` : inner);
        i = close + 1;
        continue;
      }
    }
    buf += ch;
    i++;
  }
  flushBuf();
  return out;
}

function findClosingBracket(text: string, open: number): number {
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === "\\") { i++; continue; }
    if (text[i] === "[") depth++;
    else if (text[i] === "]") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function parseDestination(raw: string): { href: string; title?: string } {
  const m = /^(?:<([^>]*)>|(\S+))(?:\s+(?:"([^"]*)"|'([^']*)'|\(([^)]*)\)))?$/.exec(raw);
  if (!m) return { href: raw, title: undefined };
  const href = m[1] ?? m[2] ?? "";
  const title = m[3] ?? m[4] ?? m[5];
  return { href, ...(title !== undefined ? { title } : { title: undefined }) };
}

function renderBlocks(blocks: BlockNode[], callbacks: RenderCallbacks, escape: boolean): string {
  let out = "";
  for (const block of blocks) {
    switch (block.kind) {
      case "heading": {
        const children = inlineHtml(callbacks, block.text, escape);
        out += typeof callbacks.heading === "function"
          ? callbacks.heading(children, { level: block.level })
          : (escape ? `<h${block.level}>${children}</h${block.level}>\n` : children);
        break;
      }
      case "paragraph": {
        const children = inlineHtml(callbacks, block.text, escape);
        out += typeof callbacks.paragraph === "function"
          ? callbacks.paragraph(children)
          : (escape ? `<p>${children}</p>\n` : children);
        break;
      }
      case "code": {
        let children: string;
        if (typeof callbacks.text === "function") {
          children = "";
          const lines = block.text.split("\n");
          const trailing = lines.length > 1 && lines[lines.length - 1] === "";
          if (trailing) lines.pop();
          for (const ln of lines) {
            children += callbacks.text(ln);
            if (trailing || ln !== lines[lines.length - 1]) children += callbacks.text("\n");
          }
          if (block.text === "") children = "";
        } else {
          children = escape ? escapeHtml(block.text) : block.text;
        }
        out += typeof callbacks.code === "function"
          ? callbacks.code(children, { language: block.language || undefined })
          : (escape ? `<pre><code${block.language ? ` class="language-${escapeAttr(block.language)}"` : ""}>${children}</code></pre>\n` : children);
        break;
      }
      case "hr":
        out += typeof callbacks.hr === "function" ? callbacks.hr() : (escape ? "<hr />\n" : "");
        break;
      case "html": {
        if (escape) { out += `${block.text}\n`; break; }
        let children = "";
        if (typeof callbacks.text === "function") {
          const lines = block.text.split("\n");
          lines.forEach((ln, idx) => {
            children += callbacks.text(ln);
            if (idx < lines.length - 1) children += callbacks.text("\n");
          });
          children += callbacks.text("\n");
        } else children = block.text;
        out += typeof callbacks.html === "function" ? callbacks.html(children) : children;
        break;
      }
      case "blockquote": {
        const children = renderBlocks(block.children, callbacks, escape);
        out += typeof callbacks.blockquote === "function"
          ? callbacks.blockquote(children)
          : (escape ? `<blockquote>\n${children}</blockquote>\n` : children);
        break;
      }
      case "list": {
        let itemsOut = "";
        for (const item of block.items) {
          let children: string;
          const tightParagraph = block.tight && item.length === 1 && item[0].kind === "paragraph";
          if (tightParagraph && item[0].kind === "paragraph") {
            children = inlineHtml(callbacks, item[0].text, escape);
          } else {
            children = renderBlocks(item, callbacks, escape);
          }
          itemsOut += typeof callbacks.listItem === "function"
            ? callbacks.listItem(children)
            : (escape ? `<li>${children.replace(/\n$/, "")}</li>\n` : children);
        }
        out += typeof callbacks.list === "function"
          ? callbacks.list(itemsOut, { ordered: block.ordered, start: block.start, depth: 0 })
          : (escape ? (block.ordered ? `<ol${block.start !== undefined && block.start !== 1 ? ` start="${block.start}"` : ""}>\n${itemsOut}</ol>\n` : `<ul>\n${itemsOut}</ul>\n`) : itemsOut);
        break;
      }
      case "table": {
        const td = (tag: string, cell: string): string => {
          const children = inlineHtml(callbacks, cell, escape);
          const cb = callbacks[tag];
          return typeof cb === "function" ? cb(children) : (escape ? `<${tag === "th" ? "th" : "td"}>${children}</${tag === "th" ? "th" : "td"}>` : children);
        };
        const tr = (cells: string[], tag: "th" | "td"): string => {
          const inner = cells.map((c) => td(tag, c)).join("");
          return typeof callbacks.tr === "function" ? callbacks.tr(inner) : (escape ? `<tr>${inner}</tr>\n` : inner);
        };
        const headInner = block.head.map((row) => tr(row, "th")).join("");
        const bodyInner = block.rows.map((row) => tr(row, "td")).join("");
        const thead = typeof callbacks.thead === "function" ? callbacks.thead(headInner) : (escape ? `<thead>\n${headInner}</thead>\n` : headInner);
        const tbody = typeof callbacks.tbody === "function" ? callbacks.tbody(bodyInner) : (escape ? `<tbody>\n${bodyInner}</tbody>\n` : bodyInner);
        const inner = thead + tbody;
        out += typeof callbacks.table === "function" ? callbacks.table(inner) : (escape ? `<table>\n${inner}</table>\n` : inner);
        break;
      }
    }
  }
  return out;
}

export function render(source: string, callbacks: RenderCallbacks, _options?: MarkdownOptions): string {
  const normalized = String(source ?? "").replace(/\r\n?/g, "\n");
  const lines = normalized.split("\n");
  if (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
  const blocks = parseBlocks(lines);
  return renderBlocks(blocks, callbacks, false);
}

export function html(source: string, options?: MarkdownOptions): string {
  const normalized = String(source ?? "").replace(/\r\n?/g, "\n");
  const lines = normalized.split("\n");
  if (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
  const blocks = parseBlocks(lines);
  const callbacks: RenderCallbacks = {
    heading: (c, m) => `<h${m?.level ?? 1}>${c}</h${m?.level ?? 1}>\n`,
    paragraph: (c) => `<p>${c}</p>\n`,
    blockquote: (c) => `<blockquote>\n${c}</blockquote>\n`,
    list: (c, m) => {
      if (m?.ordered) {
        const start = m.start !== undefined && m.start !== 1 ? ` start="${m.start}"` : "";
        return `<ol${start}>\n${c}</ol>\n`;
      }
      return `<ul>\n${c}</ul>\n`;
    },
    listItem: (c) => `<li>${c.replace(/\n$/, "")}</li>\n`,
    code: (c, m) => `<pre><code${m?.language ? ` class="language-${escapeAttr(m.language)}"` : ""}>${c}</code></pre>\n`,
    html: (c) => `${c}\n`,
    hr: () => "<hr />\n",
    table: (c) => `<table>\n${c}</table>\n`,
    thead: (c) => `<thead>\n${c}</thead>\n`,
    tbody: (c) => `<tbody>\n${c}</tbody>\n`,
    tr: (c) => `<tr>${c}</tr>\n`,
    th: (c) => `<th>${c}</th>`,
    td: (c) => `<td>${c}</td>`,
    strong: (c) => `<strong>${c}</strong>`,
    emphasis: (c) => `<em>${c}</em>`,
    strikethrough: (c) => `<del>${c}</del>`,
    link: (c, m) => `<a href="${escapeAttr(m?.href ?? "")}"${m?.title ? ` title="${escapeAttr(m.title)}"` : ""}>${c}</a>`,
    image: (c, m) => `<img src="${escapeAttr(m?.src ?? "")}" alt="${escapeAttr(stripTags(c))}"${m?.title ? ` title="${escapeAttr(m.title)}"` : ""} />`,
    codespan: (c) => `<code>${escapeHtml(c)}</code>`,
    text: (c) => escapeHtml(c),
  };
  return renderBlocks(blocks, callbacks, true);
}

function stripTags(s: string): string {
  return s.replace(/<[^>]*>/g, "");
}

export const markdown = { render, html };
