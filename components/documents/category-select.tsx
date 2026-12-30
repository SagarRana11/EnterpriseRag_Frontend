"use client";

import ui from "@/components/ui/ui.module.css";

import type { Categories } from "./use-categories";

// FR-WEBPII-04: the kind of document decides which rules mask its personal data.
export function CategorySelect({
  categories,
  value,
  onChange,
  onRetry,
}: {
  categories: Categories;
  value: string | undefined;
  onChange: (id: string) => void;
  onRetry: () => void;
}) {
  if (categories.status === "off") return null;
  if (categories.status === "loading") return <p className={ui.muted}>Loading categories…</p>;
  if (categories.status === "error")
    return (
      <p role="alert" className={ui.alert}>
        Could not load the document categories.{" "}
        <button type="button" className={ui.textButton} onClick={onRetry}>
          Try again
        </button>
      </p>
    );
  return (
    <label className={ui.field}>
      What kind of documents are these?
      <select
        className={ui.input}
        value={value ?? ""}
        onChange={(e) => onChange(e.target.value)}
        aria-describedby="category-hint"
      >
        <option value="" disabled>
          Choose a category
        </option>
        {categories.all
          .filter((c) => c.enabled)
          .map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
      </select>
      <span id="category-hint" className={ui.muted}>
        It decides how personal data is masked. You check the result before anyone can search it.
      </span>
    </label>
  );
}
