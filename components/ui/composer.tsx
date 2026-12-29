"use client";

import { type ReactNode, type Ref, useId } from "react";

import { Icon } from "./icons";
import styles from "./composer.module.css";

// The one question box used on Home, Assistant and Search. Enter sends, Shift+Enter adds a line.
export function Composer({
  label,
  value,
  onChange,
  onSubmit,
  placeholder,
  submitLabel,
  submitDisabled = false,
  maxLength,
  autoFocus,
  inputRef,
  children,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  placeholder: string;
  submitLabel: string;
  submitDisabled?: boolean;
  maxLength?: number;
  autoFocus?: boolean;
  inputRef?: Ref<HTMLTextAreaElement>;
  children?: ReactNode;
}) {
  const id = useId();
  return (
    <form
      className={styles.composer}
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <label className={styles.srOnly} htmlFor={id}>
        {label}
      </label>
      <textarea
        id={id}
        ref={inputRef}
        className={styles.input}
        value={value}
        rows={1}
        maxLength={maxLength}
        placeholder={placeholder}
        autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            onSubmit();
          }
        }}
      />
      <div className={styles.bar}>
        <div className={styles.tools}>{children}</div>
        <button type="submit" className={styles.submit} disabled={submitDisabled}>
          {submitLabel}
          <Icon name="arrowUp" size={16} />
        </button>
      </div>
    </form>
  );
}
