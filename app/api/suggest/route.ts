import type { NextRequest } from "next/server";
import { suggest } from "@/domain/search";
import { CUISINE_WORD } from "@/domain/vocabulary";
import { contextIf } from "@/server/app";
import { asAccount } from "@/server/db";
import { load } from "@/server/store";
import { pictureOf } from "@/server/views";

/** D2: suggestions while typing. */
export async function GET(request: NextRequest) {
  const x = await contextIf("onboarded");
  if (!x) return Response.json(null, { status: 401 });
  const { person } = await asAccount(x.db, x.accountId, (q) => load(q, x.catalogue));
  const s = suggest(person, x.catalogue, (request.nextUrl.searchParams.get("q") ?? "").slice(0, 100));
  return Response.json({ recipes: s.recipes.map(({ id, name }) => ({ id, name, ...pictureOf(x.catalogue.recipes.find((r) => r.id === id)!) })), foods: s.ingredients.map((i) => ("matched" in i && i.matched ? `${i.name} (${i.matched})` : i.name)), search: s.ingredients.map((i) => i.name), cuisines: s.cuisines.map((k) => ({ id: k, name: CUISINE_WORD[k] })) });
}
