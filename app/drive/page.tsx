import { redirect } from "next/navigation";

// Google Drive is part of Documents (spec 016). Google sign-in may still return here, with its
// result in `gdrive`.
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { gdrive } = await searchParams;
  redirect(
    gdrive === "connected" || gdrive === "error" ? `/documents?gdrive=${gdrive}` : "/documents",
  );
}
