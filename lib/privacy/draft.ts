import {
  type Action,
  ACTIONS,
  type EntityInfo,
  type Label,
  LABELS,
  type Policy,
  type Rule,
} from "./types";

// A policy while somebody edits it: one action per type and label ("" is any label).
export type Draft = { rules: Record<string, Action>; locks: Record<string, Action> };

export const ruleKey = (entity: string, label: Label | null) => `${entity} ${label ?? ""}`;

export function toDraft(policy: Policy): Draft {
  return {
    rules: Object.fromEntries(policy.rules.map((r) => [ruleKey(r.entity, r.label), r.action])),
    locks: { ...policy.locks },
  };
}

export function toRules(draft: Draft, entities: EntityInfo[]): Rule[] {
  return entities.flatMap(({ entity }) =>
    ([null, ...LABELS] as const).flatMap((label) => {
      const action = draft.rules[ruleKey(entity, label)];
      return action ? [{ entity, label, action }] : [];
    }),
  );
}

const strictness = (a: Action) => ACTIONS.indexOf(a);

// Backend FR-PII-04: never weaker than the lock, and partial only where a type has that form.
export function canUse(action: Action, info: EntityInfo, lock: Action | null | undefined) {
  return (
    (action !== "partial" || info.partial) && (!lock || strictness(action) >= strictness(lock))
  );
}

// A stricter lock takes the weaker rules of its type along.
export function withLock(draft: Draft, entity: string, lock: Action | null): Draft {
  const locks = { ...draft.locks };
  if (lock) locks[entity] = lock;
  else delete locks[entity];
  const rules = Object.fromEntries(
    Object.entries(draft.rules).map(([key, action]) => [
      key,
      lock && key.startsWith(`${entity} `) && strictness(action) < strictness(lock) ? lock : action,
    ]),
  );
  return { rules, locks };
}

export function withRule(
  draft: Draft,
  entity: string,
  label: Label | null,
  action: Action | null,
): Draft {
  const rules = { ...draft.rules };
  if (action) rules[ruleKey(entity, label)] = action;
  else delete rules[ruleKey(entity, label)];
  return { ...draft, rules };
}

const sorted = (r: Record<string, string>) => JSON.stringify(Object.entries(r).sort());
export const sameDraft = (a: Draft, b: Draft) =>
  sorted(a.rules) === sorted(b.rules) && sorted(a.locks) === sorted(b.locks);
