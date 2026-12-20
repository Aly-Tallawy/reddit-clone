import { Link } from "react-router-dom";
import { mentionPattern } from "./useMentions";

export const commentFormats = [
  { label: "Bold", marker: "**", icon: <strong>B</strong> },
  { label: "Italic", marker: "*", icon: <em>I</em> },
  { label: "Strikethrough", marker: "~~", icon: <s>S</s> },
  { label: "Inline code", marker: "`", icon: <code>&lt;/&gt;</code> },
  { label: "Block quote", marker: "> ", icon: "❝" },
];

function selectedLines(text, start, end) {
  const lineStart = text.slice(0, start).lastIndexOf("\n") + 1;
  const last = end > start && text[end - 1] === "\n" ? end - 1 : end;
  const nextBreak = text.indexOf("\n", last);
  const lineEnd = nextBreak < 0 ? text.length : nextBreak;
  return { lineStart, lineEnd, lines: text.slice(lineStart, lineEnd).split("\n") };
}

export function activeFormats(text, start, end) {
  const { lineStart, lines } = selectedLines(text, start, end);
  const active = new Map();
  if (lines.every(line => line.startsWith("> "))) active.set("> ", true);
  if (lines.length > 1) {
    const before = text.slice(0, start);
    const after = text.slice(end);
    const selected = text.slice(start, end).split("\n");
    for (const marker of Object.keys(tags).concat("`")) {
      if (marker === "*" && before.endsWith("**") && !before.endsWith("***")) continue;
      if (before.endsWith(marker) && after.startsWith(marker)
          && selected.every((line, i) => !line || (
            (i === 0 || line.startsWith(marker)) && (i === selected.length - 1 || line.endsWith(marker))
          ))) {
        active.set(marker, true);
      }
    }
    return active;
  }

  // Use the same delimiter pairs as the renderer, including nested styles.
  inline(lines[0], true, (marker, from, to) => {
    if (lineStart + from <= start && end <= lineStart + to) {
      active.set(marker, { from: lineStart + from, to: lineStart + to });
    }
  });
  // Empty pairs inserted before typing have no rendered span yet.
  if (start === end && !active.has("`")) {
    for (const marker of ["**", "*", "~~", "`"]) {
      if (text.slice(0, start).endsWith(marker) && text.slice(end).startsWith(marker)) {
        active.set(marker, { from: start, to: end });
        break;
      }
    }
  }
  return active;
}

export function formatSelection(text, start, end, marker) {
  if (marker === "> ") {
    const { lineStart, lineEnd, lines } = selectedLines(text, start, end);
    const remove = lines.every(line => line.startsWith(marker));
    const changed = lines.map(line => remove ? line.slice(2) : marker + line).join("\n");
    const value = text.slice(0, lineStart) + changed + text.slice(lineEnd);
    const from = Math.max(lineStart, start + (remove ? -2 : 2));
    return { value, start: from, end: Math.max(from, end + value.length - text.length) };
  }

  const range = activeFormats(text, start, end).get(marker);
  // Re-enter an adjacent span without creating consecutive delimiter pairs.
  if (!range && start === end && Object.hasOwn(tags, marker) && start >= marker.length) {
    const caret = start - marker.length;
    const previous = activeFormats(text, caret, caret).get(marker);
    if (previous?.to === caret && previous.from < caret) {
      return { value: text, start: caret, end: caret };
    }
  }
  if (range && range !== true) {
    const { from, to } = range;
    // A collapsed caret exits the style. Only unwrap selected text or an unused pair.
    if (start === end && from < to && Object.hasOwn(tags, marker)) {
      const caret = to + marker.length;
      return { value: text, start: caret, end: caret };
    }
    return {
      value: text.slice(0, from - marker.length) + text.slice(from, to) + text.slice(to + marker.length),
      start: start - marker.length, end: end - marker.length,
    };
  }

  if (end > start) {
    while (start < end && text[start] === "\n") start++;
    while (end > start && text[end - 1] === "\n") end--;
  }
  const before = text.slice(0, start);
  const after = text.slice(end);
  const selected = text.slice(start, end);
  const lines = selected.split("\n");
  if (range === true) {
    const unwrapped = (marker + selected + marker).split("\n")
      .map(line => line.slice(marker.length, -marker.length)).join("\n");
    return {
      value: before.slice(0, -marker.length) + unwrapped + after.slice(marker.length),
      start: start - marker.length, end: start - marker.length + unwrapped.length,
    };
  }
  const wrapped = lines.map(line =>
    line || !selected ? marker + line + marker : line
  ).join("\n");
  return {
    value: before + wrapped + after,
    start: start + marker.length, end: start + wrapped.length - marker.length,
  };
}

function renderMentions(text) {
  if (!text.includes("@")) return text;
  return text.split(mentionPattern).map((part, index) =>
    index % 2 === 0 ? part : (
      <Link key={index} className="comment-mention" dir="ltr" to={`/u/${part.slice(1)}`}>
        {part}
      </Link>
    )
  );
}

// Only the toolbar's delimiters create elements. Unmatched markers stay literal.
const tags = { "**": "strong", "*": "em", "~~": "s" };
function inline(text, plain, onRange) {
  const parts = text.split(/(`[^`\n]+`|\*+|~{2,})/);
  const stack = [{ children: [] }];
  let offset = 0;
  for (const part of parts) {
    if (!part) continue;
    offset += part.length;
    const current = stack.at(-1);
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      const code = part.slice(1, -1);
      onRange?.("`", offset - part.length + 1, offset - 1);
      current.children.push(plain ? code : <code key={current.children.length}>{code}</code>);
    } else if (part === "***" || Object.hasOwn(tags, part)) {
      let remaining = part;
      while (remaining) {
        const frame = stack.at(-1);
        if (frame.marker && frame.children.length && remaining.startsWith(frame.marker)) {
          stack.pop();
          onRange?.(frame.marker, frame.from, offset - remaining.length);
          const parent = stack.at(-1).children;
          const Tag = tags[frame.marker];
          parent.push(plain ? frame.children.join("") : <Tag key={parent.length}>{frame.children}</Tag>);
          remaining = remaining.slice(frame.marker.length);
        } else {
          const marker = remaining.slice(0, 2);
          if (stack.some(entry => entry.marker === marker)) {
            frame.children.push(marker);
          } else {
            stack.push({ marker, from: offset - remaining.length + marker.length, children: [] });
          }
          remaining = remaining.slice(marker.length);
        }
      }
    } else {
      current.children.push(plain ? part : renderMentions(part));
    }
  }
  const result = stack.flatMap(frame => frame.marker ? [frame.marker, ...frame.children] : frame.children);
  return plain ? result.join("") : result;
}

function parseLines(text, plain) {
  return text.split("\n").map((line, index) => {
    const quoted = line.startsWith("> ");
    const content = inline(quoted ? line.slice(2) : line, plain);
    if (plain) return content;
    const Tag = quoted ? "blockquote" : "div";
    return <Tag key={index} dir="auto">{line ? content : <br />}</Tag>;
  });
}

export function commentText(text) {
  return parseLines(text, true).join("\n");
}

export function CommentContent({ text }) {
  return parseLines(text, false);
}
