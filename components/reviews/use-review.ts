"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { AuthFetch } from "@/components/documents/use-documents";
import { detail, type Notice } from "@/components/evaluation/use-load";
import type {
  Action,
  Detection,
  Group,
  GroupsPage,
  Label,
  Part,
  PartsPage,
  ReviewDetail,
} from "@/lib/privacy/types";

export type Filter = { entity: string; label: Label | ""; action: Action | ""; uncertain: boolean };
export const NO_FILTER: Filter = { entity: "", label: "", action: "", uncertain: false };

// `unreadable`: the stored copy cannot be read. `closed`: released, only admins may still read it.
export type TextState = "loading" | "ready" | "unreadable" | "closed" | "failed";

// The loaded stretch of the text; `start` is the number of its first part.
export type Stretch = { revision: number; start: number; parts: Part[]; total: number };
export type Found = { revision: number; groups: Group[]; total: number; filter: Filter };

const PAGE = 30;
const MOST = 100; // backend limit for one page of parts
const GROUPS = 50;
// After an error the backend tries again later and later, so the page asks less often too.
const SLOWER = 5;

export const goesOn = (r: ReviewDetail | null) =>
  r !== null && (r.state === "evaluating" || r.state === "releasing");

class Refused extends Error {
  constructor(readonly status: number) {
    super(String(status));
  }
}

function query(filter: Filter, offset: number, limit: number): string {
  const q = new URLSearchParams({ offset: String(offset), limit: String(limit) });
  if (filter.entity) q.set("entity", filter.entity);
  if (filter.label) q.set("label", filter.label);
  if (filter.action) q.set("action", filter.action);
  if (filter.uncertain) q.set("uncertain", "true");
  return q.toString();
}

// One review: its state, a stretch of its text and its groups, all of the same revision.
export function useReview(authFetch: AuthFetch, id: string, pollMs: number) {
  const base = `/api/privacy/reviews/${id}`;
  const [review, setReview] = useState<ReviewDetail | null>(null);
  const [problem, setProblem] = useState<"gone" | "failed" | null>(null);
  const [text, showText] = useState<Stretch | null>(null);
  const [textState, setTextState] = useState<TextState>("loading");
  const [found, setFound] = useState<Found | null>(null);
  const [filter, setFilterState] = useState<Filter>(NO_FILTER);
  const [notice, setNotice] = useState<Notice>(null);
  const [busy, setBusy] = useState(false);
  const [beat, setBeat] = useState(0);
  // Newest load wins; a page that belongs to an older one is dropped.
  const newest = useRef(0);
  const shown = useRef({ start: 0, count: PAGE, groups: GROUPS, filter: NO_FILTER });
  const paging = useRef<Promise<void> | null>(null);
  const finds = useRef(0);
  // The text on the page now, for requests that waited for others.
  const onPage = useRef<Stretch | null>(null);
  const setText = useCallback((next: Stretch | null) => {
    onPage.current = next;
    showText(next);
  }, []);

  const get = useCallback(
    async <T>(path: string): Promise<T> => {
      const resp = await authFetch(`${base}${path}`);
      if (!resp.ok) throw new Refused(resp.status);
      return (await resp.json()) as T;
    },
    [authFetch, base],
  );

  // Parts from `start` on; pages of one stretch must have the same revision.
  const stretch = useCallback(
    async (start: number, count: number): Promise<Stretch> => {
      const parts: Part[] = [];
      let page: PartsPage;
      let next: number | null = start;
      do {
        page = await get<PartsPage>(
          `/elements?offset=${next}&limit=${Math.min(MOST, count - parts.length)}`,
        );
        parts.push(...page.parts);
        next = page.next_offset;
      } while (next !== null && parts.length < count);
      return { revision: page.revision, start, parts, total: page.total };
    },
    [get],
  );

  const load = useCallback(async (): Promise<ReviewDetail | null> => {
    const mine = ++newest.current;
    const current = () => mine === newest.current;
    try {
      // FR-WEBPII-20: text and groups of different revisions are never shown together.
      for (let tries = 0; tries < 3; tries++) {
        const next = await get<ReviewDetail>("");
        if (!current()) return null;
        setProblem(null);
        // FR-WEBPII-20: a change names the revision of the review, so the review never runs ahead
        // of the text on the page.
        if (!onPage.current) setReview(next);
        if (next.state === "evaluating" || next.state === "rejected") {
          setReview(next);
          setText(null);
          setFound(null);
          setTextState("loading");
          return next;
        }
        try {
          const want = shown.current;
          const [parts, groups] = await Promise.all([
            stretch(want.start, want.count),
            get<GroupsPage>(`/groups?${query(want.filter, 0, Math.min(200, want.groups))}`),
          ]);
          if (!current()) return null;
          if (parts.revision !== next.revision || groups.revision !== next.revision) continue;
          setReview(next);
          // Somebody read on or jumped while this ran: only the groups are new then.
          const moved = shown.current.start !== want.start || shown.current.count !== want.count;
          if (!moved || onPage.current?.revision !== parts.revision) setText(parts);
          setFound({ ...groups, filter: want.filter });
          setTextState("ready");
        } catch (error) {
          if (!current()) return null;
          const status = error instanceof Refused ? error.status : 0;
          setReview(next);
          setTextState(status === 409 ? "unreadable" : status === 403 ? "closed" : "failed");
          setText(null);
          setFound(null);
        }
        return next;
      }
      setTextState("failed");
      setText(null);
      setFound(null);
    } catch (error) {
      if (current())
        setProblem(error instanceof Refused && error.status === 404 ? "gone" : "failed");
    } finally {
      if (current()) setBeat((n) => n + 1);
    }
    return null;
  }, [get, setText, stretch]);

  useEffect(() => {
    const first = setTimeout(() => void load(), 0);
    return () => clearTimeout(first);
  }, [load]);

  // FR-WEBPII-22
  const waits = goesOn(review) || problem === "failed";
  const pause = review?.error ? pollMs * SLOWER : pollMs;
  useEffect(() => {
    if (!waits) return;
    const timer = setTimeout(() => (document.hidden ? setBeat((n) => n + 1) : void load()), pause);
    return () => clearTimeout(timer);
  }, [beat, load, pause, waits]);

  // Runs one page request at a time; another revision in between loads everything again.
  const page = async (run: (mine: number) => Promise<void>, wait = false) => {
    if (paging.current && !wait) return;
    while (paging.current) await paging.current;
    const mine = newest.current;
    const running = run(mine).catch(async () => {
      if (mine === newest.current) await load();
    });
    paging.current = running;
    await running;
    paging.current = null;
  };
  const put = (next: Stretch) => {
    shown.current = { ...shown.current, start: next.start, count: next.parts.length };
    setText(next);
  };

  const more = () =>
    page(async (mine) => {
      if (!text || text.start + text.parts.length >= text.total) return;
      const next = await stretch(text.start + text.parts.length, PAGE);
      if (mine !== newest.current) return;
      if (next.revision !== text.revision) return void (await load());
      put({ ...text, parts: [...text.parts, ...next.parts] });
    });

  const earlier = () =>
    page(async (mine) => {
      if (!text || text.start === 0) return;
      const start = Math.max(0, text.start - PAGE);
      const next = await stretch(start, text.start - start);
      if (mine !== newest.current) return;
      if (next.revision !== text.revision) return void (await load());
      put({ ...text, start, parts: [...next.parts, ...text.parts] });
    });

  const moreGroups = () =>
    page(async (mine) => {
      // Groups of a filter that was just left must not start the list of the new one.
      if (!found || found.filter !== shown.current.filter) return;
      const next = await get<GroupsPage>(
        `/groups?${query(shown.current.filter, found.groups.length, GROUPS)}`,
      );
      if (mine !== newest.current) return;
      if (next.revision !== found.revision) return void (await load());
      const groups = [...found.groups, ...next.groups];
      shown.current = { ...shown.current, groups: groups.length };
      setFound({ ...next, groups, filter: found.filter });
    });

  const setFilter = (next: Filter) => {
    setFilterState(next);
    shown.current = { ...shown.current, filter: next, groups: GROUPS };
    void load();
  };

  // FR-WEBPII-15: the first place of a group. The text is read on until it turns up, and shown
  // from there, so a long sheet is not drawn as a whole.
  const find = async (group: Group): Promise<Detection | null> => {
    const at = (parts: Part[]) =>
      parts.findIndex((p) => p.detections.some((d) => d.group === group.group));
    const first = (part: Part) => part.detections.find((d) => d.group === group.group) ?? null;
    const revision = found?.revision;
    const mineFind = ++finds.current; // the group chosen last wins
    if (text) {
      const here = at(text.parts);
      if (here >= 0 && text.start === 0) return first(text.parts[here]);
    }
    let answer: Detection | null = null;
    await page(async (mine) => {
      for (let from = 0; from !== -1;) {
        if (mineFind !== finds.current) return;
        const next = await stretch(from, MOST);
        if (mine !== newest.current || mineFind !== finds.current) return;
        if (next.revision !== revision) {
          // A group has another number in another revision.
          await load();
          setNotice({ kind: "error", text: "The review changed. Choose the value again." });
          return;
        }
        const here = at(next.parts);
        if (here >= 0) {
          answer = first(next.parts[here]);
          put({ ...next, start: from + here, parts: next.parts.slice(here, here + PAGE) });
          return;
        }
        from = from + next.parts.length < next.total && next.parts.length ? from + MOST : -1;
      }
    }, true);
    return answer;
  };

  // Sends one change and shows what came of it. FR-WEBPII-21: nothing is sent twice on its own.
  const change = async (
    method: "POST" | "PUT" | "DELETE",
    path: string,
    body: unknown,
    done: string | ((after: ReviewDetail | null) => string),
  ): Promise<boolean> => {
    setBusy(true);
    setNotice(null);
    try {
      const resp = await authFetch(`${base}${path}`, {
        method,
        ...(body !== undefined && {
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        }),
      });
      if (resp.ok) {
        const after = await load();
        setNotice({ kind: "ok", text: typeof done === "string" ? done : done(after) });
        return true;
      }
      const said = await detail(resp, `That did not work (${resp.status}). Try again.`);
      if (resp.status === 409 || resp.status === 404) await load();
      setNotice({
        kind: "error",
        text:
          resp.status === 409
            ? `This review changed in the meantime, so nothing was done (${said}). This is how it looks now.`
            : resp.status === 403
              ? `Not possible: ${said}`
              : said,
      });
    } catch {
      setNotice({ kind: "error", text: "Could not reach the server. Try again." });
    } finally {
      setBusy(false);
    }
    return false;
  };

  return {
    review,
    problem,
    text,
    textState,
    found,
    filter,
    setFilter,
    notice,
    setNotice,
    busy,
    load,
    more,
    earlier,
    moreGroups,
    find,
    change,
  };
}

export type ReviewHook = ReturnType<typeof useReview>;
