import { readFileSync } from "node:fs";
import { expect, test as base, type Page, type Request } from "@playwright/test";

/**
 * Before typing an address, reloading or going back, waits until the page has finished what it was doing, as a person would.
 * Cutting a page off in the middle of a request makes the browser drop one of the two, which says nothing about Fickle.
 * Taps inside the app are never held back. For a quick Back, call history.back() in the page.
 */
export function calm(page: Page) {
  const open = new Set<Request>(), over = (r: Request) => { open.delete(r); };
  page.on("request", (r) => { open.add(r); }); page.on("requestfinished", over); page.on("requestfailed", over);
  const settled = async () => {
    const until = Date.now() + 5000;
    for (let quiet = 0; quiet < 5 && Date.now() < until; quiet = open.size ? 0 : quiet + 1) await new Promise((ok) => setTimeout(ok, 50));
    open.clear(); // a request a test holds back on purpose
  };
  const { goto, reload, goBack } = page;
  page.goto = async (...a) => { await settled(); return goto.apply(page, a); };
  page.reload = async (...a) => { await settled(); return reload.apply(page, a); };
  page.goBack = async (...a) => { await settled(); return goBack.apply(page, a); };
  return page;
}
export const test = base.extend({ context: async ({ context }, use) => { context.on("page", calm); await use(context); } });
export { expect };

const { accounts } = JSON.parse(readFileSync("db/local-accounts.json", "utf8")) as { accounts: { username: string; password: string }[] };
/** Each test uses its own tester, so tests can run side by side. */
export async function signIn(page: Page, username: string) {
  if (!page.url().includes("/signin")) await page.goto("/signin");
  await page.getByLabel("Username").fill(username);
  await page.getByLabel("Password", { exact: true }).fill(accounts.find((a) => a.username === username)!.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/signin"));
}
export interface Answers { diet?: string; allergies?: string[]; jain?: boolean }
/** From sign-in to Home, answering only what is required. */
export async function onboard(page: Page, username: string, a: Answers = {}) {
  await signIn(page, username);
  await page.getByRole("button", { name: "I agree" }).click();
  await choose(page, a.diet ?? "Non-vegetarian");
  await page.getByRole("button", { name: "Continue" }).click();
  if (a.diet === "Jain") await page.getByRole("button", { name: "Confirm my exclusions" }).click();
  await expect(page.getByRole("heading", { name: "Any allergies?" })).toBeVisible();
  for (const x of a.allergies ?? ["No allergies"]) await choose(page, x);
  await page.getByRole("button", { name: "Continue" }).click();
  for (const title of ["Foods you never eat", "What do you like?", "How do you cook?", "Any nutrition preference?"]) {
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await page.getByRole("button", { name: "Skip" }).click();
  }
  await page.getByRole("button", { name: "Finish and see recipes" }).click();
  await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
}
/** The visible label sits over a real checkbox or radio, exactly as a finger would find it. */
export const choose = (page: Page, name: string) => page.getByRole("dialog").or(page.locator("main")).locator("label").filter({ hasText: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`) }).first().click();
export const tab = (page: Page, name: string) => page.getByRole("navigation", { name: "Main" }).getByRole("link", { name }).click();
/** Opens a page whose text has arrived but whose code has not, as on a slow phone. `ready` lets the code through. */
export async function halfLoaded(page: Page, url: string) {
  let open: () => void = () => {};
  const gate = new Promise<void>((ok) => { open = ok; });
  await page.route("**/_next/static/**/*.js*", async (r) => { await gate; await r.continue(); });
  await page.goto(url, { waitUntil: "commit" });
  return async () => { open(); await page.waitForLoadState("load"); await page.waitForLoadState("networkidle"); await page.unrouteAll({ behavior: "ignoreErrors" }); };
}
