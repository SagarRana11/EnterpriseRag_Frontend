// The small part of Markdown models use in answers. Anything else stays as plain text.
export type Inline = { kind: "text" | "strong" | "code"; text: string };
export type Block =
  | { kind: "p"; content: Inline[] }
  | { kind: "h"; content: Inline[] }
  | { kind: "ul"; items: Inline[][]; start: number }
  | { kind: "ol"; items: Inline[][]; start: number }
  | { kind: "pre"; text: string };

export function inline(text: string): Inline[] {
  return text
    .split(/(\*\*[^*\n]+\*\*|`[^`\n]+`)/)
    .filter(Boolean)
    .map((part) =>
      /^\*\*.+\*\*$/.test(part)
        ? { kind: "strong", text: part.slice(2, -2) }
        : /^`.+`$/.test(part)
          ? { kind: "code", text: part.slice(1, -1) }
          : { kind: "text", text: part },
    );
}

export function blocks(source: string): Block[] {
  const out: Block[] = [];
  let para: string[] = [];
  let fence: string[] | null = null;
  const flush = () => {
    if (para.length) out.push({ kind: "p", content: inline(para.join("\n")) });
    para = [];
  };
  for (const line of source.split("\n")) {
    if (line.trimStart().startsWith("```")) {
      if (fence) {
        out.push({ kind: "pre", text: fence.join("\n") });
        fence = null;
      } else {
        flush();
        fence = [];
      }
      continue;
    }
    if (fence) {
      fence.push(line);
      continue;
    }
    const heading = /^#{1,6}\s+(.+)$/.exec(line);
    const bullet = /^\s*[-*•]\s+(.+)$/.exec(line);
    const number = /^\s*(\d+)[.)]\s+(.+)$/.exec(line);
    if (!line.trim()) flush();
    else if (heading) {
      flush();
      out.push({ kind: "h", content: inline(heading[1]) });
    } else if (bullet || number) {
      flush();
      const kind = bullet ? "ul" : "ol";
      const item = inline(bullet ? bullet[1] : number![2]);
      const last = out.at(-1);
      if (last && last.kind === kind) last.items.push(item);
      else out.push({ kind, items: [item], start: number ? Number(number[1]) : 1 });
    } else para.push(line);
  }
  flush();
  // A fence still open means the answer is streaming: show what has arrived.
  if (fence) out.push({ kind: "pre", text: fence.join("\n") });
  return out;
}
