import { redirect } from "next/navigation";

const TAB_TO_SEGMENT: Record<string, string> = {
  upload: "upload",
  projects: "library",
  search: "search",
};

export default async function AppIndex({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string } & Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const tab = typeof sp.tab === "string" ? (sp.tab as string) : undefined;

  if (tab && TAB_TO_SEGMENT[tab]) {
    const rest = Object.fromEntries(
      Object.entries(sp).filter(([k]) => k !== "tab")
    );
    const query = new URLSearchParams(
      Object.entries(rest)
        .filter(([, v]) => typeof v === "string")
        .map(([k, v]) => [k, v as string])
        .filter(([, v]) => v !== undefined)
    ).toString();
    redirect(`/app/${TAB_TO_SEGMENT[tab]}${query ? `?${query}` : ""}`);
  }

  redirect("/app/library");
}

