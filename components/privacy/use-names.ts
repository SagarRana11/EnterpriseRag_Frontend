import { useLoad } from "@/components/evaluation/use-load";

type User = { id: string; email: string };

// Names by id. An id without a name is only called gone when the list is there.
export function named(names: ReadonlyMap<string, string>, loaded: boolean, gone: string) {
  return (id: string) => names.get(id) ?? (loaded ? gone : "Name not loaded");
}

// Emails by user id, for Super Admins only: the backend sends ids here.
export function useEmails() {
  const { data } = useLoad<User[]>("/api/admin/users");
  const emails: ReadonlyMap<string, string> = new Map((data ?? []).map((u) => [u.id, u.email]));
  return { emails, person: named(emails, data !== null, "Someone who left") };
}
