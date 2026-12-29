import { redirect } from "next/navigation";

// Upload is part of Documents (spec 016); old links and bookmarks still arrive there.
export default function Page() {
  redirect("/documents");
}
