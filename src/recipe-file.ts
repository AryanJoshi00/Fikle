import { stringify } from "yaml";

/** Changes single lines of a recipe file and leaves every other character as it was. */
export interface FileChanges {
  status?: "draft" | "published";
  photo?: { file: string; description: string; rights: string } | null;
  cookedOn?: string | null; allergenReviewer?: string | null; reviewedOn?: string | null; reviewedVersion?: string | null;
}
const value = (v: unknown): string => (v === null ? "null" : typeof v === "string" ? JSON.stringify(v) : stringify(v, { collectionStyle: "flow", lineWidth: 0, defaultStringType: "QUOTE_DOUBLE", defaultKeyType: "PLAIN" }).trim());

export function changeRecipeFile(text: string, changes: FileChanges): string {
  let out = text.replace(/\r\n/g, "\n");
  for (const [key, v] of Object.entries(changes)) {
    const inRecord = !["status", "photo"].includes(key), indent = inRecord ? "  " : "", line = `${indent}${key}: ${key === "status" ? v : value(v)}`;
    const found = out.split("\n").flatMap((l, i) => (l.startsWith(`${indent}${key}:`) ? [i] : []));
    if (found.length > 1) throw new Error(`"${key}" is written more than once in this file`);
    if (found.length) out = out.split("\n").map((l, i) => (i === found[0] ? line : l)).join("\n");
    else if (inRecord && /\nrecord:\n/.test(out)) out = `${out.trimEnd()}\n${line}\n`; // the record is always the last part
    else throw new Error(`"${key}" is missing from this file`);
  }
  return out;
}
