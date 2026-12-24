import type { NextRequest } from "next/server";
import { readBrowse } from "@/domain/filter-url";
import { search } from "@/domain/search";
import { contextIf } from "@/server/app";
import { asAccount } from "@/server/db";
import { load } from "@/server/store";

/** DIS-06: how many recipes the chosen filters would show. The same search as the results page. */
export async function GET(request: NextRequest) {
  const x = await contextIf("onboarded");
  if (!x) return Response.json(null, { status: 401 });
  const b = readBrowse(Object.fromEntries(request.nextUrl.searchParams));
  const { person } = await asAccount(x.db, x.accountId, (q) => load(q, x.catalogue));
  return Response.json({ count: search(person, x.catalogue, b.q, b.filters).results.length });
}
