import { readdirSync } from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { asAccount, migrate, openLocal, type Db } from "../src/server/db.ts";
import { describe as tell, keepTrouble, nameOf, placeOf, recentTrouble, spotOf } from "../src/server/trouble.ts";

describe("the record of errors (TEC-14)", () => {
  it("keeps the kind of page, never which recipe or what was searched", () => {
    expect(["/recipe/chole", "/recipe/chole/cook?serves=2", "/discover?q=peanut", "/start/allergies", "/profile/edit/diet", "/", ""].map(placeOf)).toEqual(["/recipe/*", "/recipe/*/cook", "/discover", "/start/*", "/profile/edit/*", "/", "/"]);
    for (const odd of ["/asha@example.com", "/recipe/a/b/c", "https://evil.example/", "/start/a/b"]) expect(placeOf(odd)).toBe("other");
  });
  it("knows every page Fickle has", () => {
    const files = readdirSync("app", { recursive: true, encoding: "utf8" }).map((f) => f.replaceAll("\\", "/")).filter((f) => /(^|\/)(page\.tsx|route\.ts)$/.test(f));
    expect(files.length).toBeGreaterThan(25);
    for (const f of files) { const path = `/${f.replace(/\(app\)\//, "").replace(/\/?(page\.tsx|route\.ts)$/, "").replace(/\[\w+\]/g, "abc")}`; if (path !== "/design") expect(placeOf(path), path).not.toBe("other"); }
  });
  it("never keeps an error's own words", () => {
    const e = Object.assign(new TypeError("asha is allergic to peanuts\n    at peanuts.js:1:1"), { code: "peanuts" }), kept = JSON.stringify(tell("change", "/recipe/peanut-chikki?note=asha", e));
    expect(kept).toContain("TypeError"); expect(kept).not.toMatch(/asha|chikki/);
    expect(nameOf("Asha's error")).toBe("Error"); expect(nameOf("PostgresError", "23505")).toBe("PostgresError 23505"); expect(nameOf("Error", "ECONNREFUSED")).toBe("Error ECONNREFUSED"); expect(nameOf("Error", "asha")).toBe("Error");
    for (const nothing of [undefined, null, "text", 4, {}]) expect(tell("page", "/", nothing)).toEqual({ source: "page", place: "/", name: "Error", spot: "" });
  });
  it("finds the place in the code, from Chrome's and Safari's way of writing it", () => {
    expect(spotOf("Error: x\n    at node:internal/a.js:1:1\n    at Home (https://cookfickle.vercel.app/_next/static/chunks/abc123.js:12:340)\n    at b.js:1:2")).toBe("abc123.js:12:340");
    expect(spotOf("go@https://cookfickle.vercel.app/_next/static/chunks/0~x-9.js:1:99\nb@c.js:1:1")).toBe("0~x-9.js:1:99"); expect(spotOf("no lines")).toBe("");
    const slow = Date.now(); spotOf(`    at ${"a.".repeat(50_000)}`); spotOf(`${"x@".repeat(50_000)}`); expect(Date.now() - slow).toBeLessThan(1000);
  });
  describe("in the database", () => {
    let db: Db; beforeAll(async () => { db = await openLocal(); await migrate(db); }, 40_000); afterAll(() => db.close());
    it("counts repeats in one row, forgets old ones, and is closed to people's requests", async () => {
      const t = tell("page", "/plan", new RangeError("x"));
      await db.tx((q) => q("insert into fickle.errors (day, version, source, place, name, spot) values (current_date - 200, 'old', 'page', '/', 'Error', '')"));
      for (let i = 0; i < 5; i++) await keepTrouble(db, t);
      await keepTrouble(db, { ...t, source: "phone" });
      const rows = await recentTrouble(db, 7); expect(rows.map((r) => [r.source, r.place, r.name, r.times, r.days])).toEqual([["page", "/plan", "RangeError", 5, 1], ["phone", "/plan", "RangeError", 1, 1]]);
      expect(await db.tx((q) => q("select 1 from fickle.errors where version = 'old'"))).toEqual([]);
      await expect(asAccount(db, "00000000-0000-0000-0000-000000000000", (q) => q("select * from fickle.errors"))).rejects.toThrow(/permission denied/);
    });
  });
});
