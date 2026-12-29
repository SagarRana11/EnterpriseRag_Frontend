import { redirect } from "next/navigation";

// The assistant is on Home; old links and bookmarks still arrive there.
export default function Page() {
  redirect("/");
}
