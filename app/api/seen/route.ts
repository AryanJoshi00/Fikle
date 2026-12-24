import * as z from "zod";
import { contextIf } from "@/server/app";
import { asAccount } from "@/server/db";
import { load, markShown, record } from "@/server/store";

const body = z.strictObject({ kind: z.enum(["shown", "opened", "kitchen_match", "shopping_opened", "search_empty"]), recipes: z.array(z.string().max(80)).max(60) });
/** PRD 13.3. Only recipes that exist are recorded, and "shown" at most once a day for each. */
export async function POST(request: Request) {
  const x = await contextIf("onboarded");
  if (!x) return new Response(null, { status: 401 });
  const p = body.safeParse(await request.json().catch(() => null));
  if (!p.success) return new Response(null, { status: 400 });
  const ids = p.data.recipes.filter((id) => x.catalogue.recipes.some((r) => r.id === id));
  await asAccount(x.db, x.accountId, async (q) => {
    if (p.data.kind === "shown") {
      const { lastShown } = (await load(q, x.catalogue)).person.activity;
      await markShown(q, ids.filter((id) => x.clock.now - (lastShown[id] ?? 0) > 12 * 3_600_000), x.clock.now);
    } else await record(q, p.data.kind, { at: x.clock.now, ...(p.data.kind === "opened" && ids[0] ? { recipeId: ids[0] } : {}) });
  });
  return new Response(null, { status: 204 });
}
