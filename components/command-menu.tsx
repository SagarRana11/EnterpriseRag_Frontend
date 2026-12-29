"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { handOff } from "@/lib/ui/handoff";

import styles from "./command-menu.module.css";
import type { NavItem } from "./nav";
import { Icon, type IconName } from "./ui/icons";
import ui from "./ui/ui.module.css";

type Command = { id: string; label: string; icon: IconName; run: () => void };

// ⌘K / Ctrl+K: jump to a page, or ask or search with what was typed.
export function CommandMenu({
  items,
  asks,
  onClose,
}: {
  items: readonly NavItem[];
  asks: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [text, setText] = useState("");
  const [at, setAt] = useState(0);

  useEffect(() => {
    const el = dialog.current;
    el?.showModal();
    return () => el?.close();
  }, []);

  const typed = text.trim();
  const commands: Command[] = items
    .filter((n) => n.label.toLowerCase().includes(typed.toLowerCase()))
    .map((n) => ({ id: n.key, label: n.label, icon: n.icon, run: () => router.push(n.href) }));
  if (typed && asks) {
    commands.push({
      id: "do-ask",
      label: `Ask “${typed}”`,
      icon: "ask",
      run: () => {
        handOff("ask", typed);
        router.push("/");
      },
    });
  }
  if (typed && items.some((n) => n.key === "search")) {
    commands.push({
      id: "do-search",
      label: `Search for “${typed}”`,
      icon: "search",
      run: () => {
        handOff("search", typed);
        router.push("/search");
      },
    });
  }
  const current = Math.min(at, commands.length - 1);
  const choose = (c: Command | undefined) => {
    if (!c) return;
    c.run();
    onClose();
  };

  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-label="Go to or ask"
      onClose={onClose}
      onClick={(e) => e.target === dialog.current && onClose()}
    >
      <div>
        <input
          className={styles.input}
          role="combobox"
          aria-label="Type a page name or a question"
          aria-expanded="true"
          aria-controls="command-list"
          aria-activedescendant={commands[current] ? `cmd-${commands[current].id}` : undefined}
          placeholder="Type a page name or a question"
          value={text}
          autoFocus
          onChange={(e) => {
            setText(e.target.value);
            setAt(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              const step = e.key === "ArrowDown" ? 1 : commands.length - 1;
              setAt(commands.length ? (current + step) % commands.length : 0);
            } else if (e.key === "Enter" && !e.nativeEvent.isComposing) {
              e.preventDefault();
              choose(commands[current]);
            }
          }}
        />
        <ul id="command-list" role="listbox" aria-label="Commands" className={styles.list}>
          {commands.map((c, i) => (
            <li
              key={c.id}
              id={`cmd-${c.id}`}
              role="option"
              aria-selected={i === current}
              className={styles.item}
              onPointerMove={() => setAt(i)}
              onClick={() => choose(c)}
            >
              <Icon name={c.icon} />
              <span>{c.label}</span>
            </li>
          ))}
        </ul>
        {commands.length === 0 && <p className={`${ui.muted} ${styles.none}`}>No page matches.</p>}
      </div>
    </dialog>
  );
}
