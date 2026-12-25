import * as z from "zod";
import { contextIf } from "@/server/app";
import { noteTrouble } from "@/server/note-trouble";
import { nameOf, placeOf, spotOf } from "@/server/trouble";

const body = z.strictObject({ name: z.string().max(60), path: z.string().max(300), stack: z.string().max(4000) });
/** An error on someone's phone (TEC-14). Only for people who are signed in, and only fixed words are kept from what it sends. */
export async function POST(request: Request) {
  if (!await contextIf("signed_in")) return new Response(null, { status: 401 });
  const p = body.safeParse(await request.json().catch(() => null));
  if (!p.success) return new Response(null, { status: 400 });
  await noteTrouble({ source: "phone", place: placeOf(p.data.path), name: nameOf(p.data.name), spot: spotOf(p.data.stack) });
  return new Response(null, { status: 204 });
}
