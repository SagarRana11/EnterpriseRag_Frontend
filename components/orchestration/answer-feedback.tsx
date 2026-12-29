"use client";

import { useState } from "react";

import { useSession } from "@/components/auth/session-provider";
import { Icon } from "@/components/ui/icons";
import ui from "@/components/ui/ui.module.css";

type Rating = "up" | "down";

const CHOICES = [
  { rating: "up", label: "Good answer", icon: "thumbUp" },
  { rating: "down", label: "Bad answer", icon: "thumbDown" },
] as const;

// FR-WEBFB-02..04. The backend cannot clear a rating, so pressing the chosen one does nothing.
export function AnswerFeedback({
  conversationId,
  messageId,
}: {
  conversationId: string;
  messageId: string;
}) {
  const { authFetch } = useSession();
  const [rating, setRating] = useState<Rating | null>(null);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  async function rate(next: Rating) {
    // One save at a time, or a slow first answer could undo the second choice.
    if (next === rating || saving) return;
    const before = rating;
    setSaving(true);
    setRating(next);
    setFailed(false);
    try {
      const resp = await authFetch(
        `/api/conversations/${conversationId}/messages/${messageId}/feedback`,
        {
          method: "PUT",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ rating: next }),
        },
      );
      if (!resp.ok) throw new Error(String(resp.status));
    } catch {
      setRating(before);
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      {CHOICES.map((c) => (
        <button
          key={c.rating}
          type="button"
          className={ui.iconButton}
          aria-label={c.label}
          title={c.label}
          aria-disabled={saving}
          aria-pressed={rating === c.rating}
          onClick={() => void rate(c.rating)}
        >
          <Icon name={c.icon} size={16} />
        </button>
      ))}
      {failed && (
        <span role="alert" className={ui.status} data-tone="bad">
          Rating not saved. Try again.
        </span>
      )}
    </>
  );
}
