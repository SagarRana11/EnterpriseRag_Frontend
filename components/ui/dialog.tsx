"use client";

import { type ReactNode, useEffect, useId, useRef } from "react";

import styles from "./dialog.module.css";
import { Icon } from "./icons";
import ui from "./ui.module.css";

// Modal on the native <dialog>: focus stays inside, Escape closes, focus returns on close.
export function Dialog({
  title,
  onClose,
  wide = false,
  children,
}: {
  title: string;
  onClose: () => void;
  // For choosing from a list or a file browser, not for a question.
  wide?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();

  useEffect(() => {
    const el = ref.current;
    el?.showModal();
    // showModal focuses Close first; a dialog that asks for text starts in its field instead.
    el?.querySelector<HTMLElement>("input[type=text], input:not([type])")?.focus();
    return () => el?.close();
  }, []);

  return (
    <dialog
      ref={ref}
      className={styles.dialog}
      data-wide={wide}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <header className={styles.head}>
        <h2 id={id}>{title}</h2>
        <button type="button" className={ui.iconButton} aria-label="Close" onClick={onClose}>
          <Icon name="close" size={16} />
        </button>
      </header>
      <div className={styles.body}>{children}</div>
    </dialog>
  );
}

export function DialogActions({ children }: { children: ReactNode }) {
  return <div className={styles.actions}>{children}</div>;
}
