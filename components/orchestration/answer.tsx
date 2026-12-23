import { blocks, type Inline } from "@/lib/agent/answer";

import styles from "./answer.module.css";

function Text({ parts }: { parts: Inline[] }) {
  return parts.map((p, i) =>
    p.kind === "strong" ? (
      <strong key={i}>{p.text}</strong>
    ) : p.kind === "code" ? (
      <code key={i}>{p.text}</code>
    ) : (
      p.text
    ),
  );
}

export function AnswerText({ text, live }: { text: string; live: boolean }) {
  return (
    <div className={styles.prose} data-live={live}>
      {blocks(text).map((b, i) => {
        if (b.kind === "pre") return <pre key={i}>{b.text}</pre>;
        if (b.kind === "h") {
          return (
            <h3 key={i}>
              <Text parts={b.content} />
            </h3>
          );
        }
        if (b.kind === "p") {
          return (
            <p key={i}>
              <Text parts={b.content} />
            </p>
          );
        }
        const items = b.items.map((item, j) => (
          <li key={j}>
            <Text parts={item} />
          </li>
        ));
        return b.kind === "ul" ? (
          <ul key={i}>{items}</ul>
        ) : (
          <ol key={i} start={b.start}>
            {items}
          </ol>
        );
      })}
    </div>
  );
}
