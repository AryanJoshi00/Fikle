import { expect, test } from "@playwright/test";
import { signIn } from "./helpers";

test("nothing is served, saved or counted without signing in and finishing the profile", async ({ page, request, baseURL }) => {
  for (const u of ["/api/suggest?q=dal", "/api/count"]) expect((await request.get(u)).status()).toBe(401);
  expect((await request.post("/api/seen", { data: { kind: "opened", recipes: ["chole"] } })).status()).toBe(401);
  for (const u of ["/", "/discover", "/recipe/chole", "/plan", "/profile", "/start", "/consent"]) { const r = await request.get(u, { maxRedirects: 0 }); expect(r.status(), u).toBe(307); expect(r.headers()["location"]).toMatch(/^\/signin/); }
  const r = await request.get("/signin"), h = r.headers();
  expect(h["content-security-policy"]).toContain("frame-ancestors 'none'"); expect(h["cache-control"]).toContain("no-store"); expect(h["x-robots-tag"]).toContain("noindex"); expect(h["x-powered-by"]).toBeUndefined();
  // Signing in only ever leads back into Fickle.
  for (const bad of ["https://evil.example", "//evil.example", "/\\evil.example"]) {
    await page.context().clearCookies(); await page.goto(`/signin?next=${encodeURIComponent(bad)}`); await signIn(page, "internal"); expect(new URL(page.url()).origin).toBe(baseURL);
  }
  const c = (await page.context().cookies()).find((x) => x.name === "fickle")!;
  expect(c).toMatchObject({ httpOnly: true, sameSite: "Lax" });
  expect((await page.request.get("/api/suggest?q=dal")).status()).toBe(401); // signed in, but no profile yet (SAF-06)
  await page.goto("/consent"); await page.getByRole("button", { name: "No thanks, sign me out" }).click(); await expect(page).toHaveURL(/\/signin/); // CON-03
});
