import type { Metadata } from "next";
import { readBrowse } from "@/domain/filter-url";
import { me } from "@/server/app";
import { SearchBox } from "@/ui/screens/discover";
import { CatchUp } from "@/ui/catch-up";

export const metadata: Metadata = { title: "Search" };
export default async function Search({ searchParams }: PageProps<"/discover/search">) {
  await me();
  return <><h1 className="sr-only">Search</h1><SearchBox start={readBrowse(await searchParams).q} /><CatchUp /></>;
}
