"use client";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createContext, Suspense, useContext, useEffect, useLayoutEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { Icon, type IconName } from "./icons";
import { cx, IconButton } from "./parts";

const TABS: { href: string; name: string; icon: IconName }[] = [
  { href: "/", name: "Home", icon: "home" }, { href: "/discover", name: "Discover", icon: "search" }, { href: "/kitchen", name: "Kitchen", icon: "kitchen" },
  { href: "/plan", name: "Plan", icon: "plan" }, { href: "/cookbook", name: "Cookbook", icon: "cookbook" },
];
const tabOf = (path: string) => TABS.find((t) => (t.href === "/" ? path === "/" : path === t.href || path.startsWith(`${t.href}/`)))?.href;

/** Where each tab was left (NAV-02). Lives as long as the app is open in this browser tab. */
const memory = { tab: "/", places: new Map<string, { url: string; y: number }>(), scrolls: new Map<string, number>(), steps: 0, last: undefined as string | undefined, before: undefined as string | undefined, popped: false, restore: undefined as number | undefined, quietUntil: 0, screen: "/" };
/** True just after Back or a tab change, when the old scroll position is being put back. */
export const isRestoring = () => Date.now() < memory.quietUntil;
/** The last screen outside the profile, attached to feedback (SET-06). */
export const lastScreen = () => memory.screen;
/** The same in words a person knows: the tab it belongs to, or a recipe. */
export const screenName = (path: string) => (path.startsWith("/recipe/") ? "a recipe" : TABS.find((t) => t.href === tabOf(path))?.name ?? "Home");

/** Newer browsers can say exactly what Back would do. For the rest, Fickle keeps count itself. */
interface Navigation { canGoBack: boolean; currentEntry: { index: number } | null; entries: () => { url: string | null }[] }
const browserHistory = () => (window as { navigation?: Navigation }).navigation;
const canGoBack = () => browserHistory()?.canGoBack ?? memory.steps > 0;
/** The page Back would open, if that is known and inside the app. */
function previousPath(): string | undefined {
  const h = browserHistory(), url = h ? h.entries()[(h.currentEntry?.index ?? 0) - 1]?.url : memory.before;
  return url ? new URL(url, window.location.href).pathname : undefined;
}
const address = () => { const q = new URLSearchParams(window.location.search).toString(); return window.location.pathname + (q ? `?${q}` : ""); };

function Tabs() {
  const path = usePathname(), search = useSearchParams().toString();
  const url = path + (search ? `?${search}` : "");
  const router = useRouter();
  const [active, setActive] = useState(tabOf(path) ?? "/");

  useLayoutEffect(() => {
    // Recipes and the profile open inside whichever tab you came from.
    memory.tab = tabOf(path) ?? memory.tab;
    setActive(memory.tab);
    if (memory.last !== undefined && memory.last !== url) {
      memory.steps = memory.popped ? Math.max(0, memory.steps - 1) : memory.steps + 1;
      memory.before = memory.popped ? undefined : memory.last;
    }
    // After a change the page behind has to load again, too late for the browser to put its old position back.
    const y = memory.restore ?? (memory.popped ? memory.scrolls.get(url) : undefined);
    memory.last = url; memory.popped = false;
    if (!path.startsWith("/profile")) memory.screen = path;
    let giveUp = () => {};
    memory.restore = undefined;
    if (y !== undefined) {
      // On a slow phone the page may still be loading, so keep trying until it is long enough, or until the person moves it.
      const until = memory.quietUntil = Date.now() + 15_000, moves = ["pointerdown", "touchstart", "wheel", "keydown"] as const;
      const done = () => { if (stop) return; stop = true; memory.quietUntil = Math.min(until, Date.now() + 1500); for (const m of moves) window.removeEventListener(m, done); };
      let stop = false;
      // Once there, hold it for a moment. After a quick Back, Next.js can still be about to scroll for the page just left.
      let there = 0;
      const go = () => {
        if (stop) return;
        if (Math.abs(window.scrollY - y) > 2) window.scrollTo(0, y);
        if (Math.abs(window.scrollY - y) <= 2) there ||= Date.now();
        if (Date.now() < until && (!there || Date.now() - there < 1000)) requestAnimationFrame(go); else done();
      };
      for (const m of moves) window.addEventListener(m, done, { passive: true });
      go();
      giveUp = done;
    }
    const keep = (at: number) => { memory.places.set(memory.tab, { url, y: at }); memory.scrolls.set(url, at); };
    const remember = () => keep(window.scrollY);
    if (y === undefined) remember(); else keep(y);
    window.addEventListener("scroll", remember, { passive: true });
    return () => { giveUp(); window.removeEventListener("scroll", remember); };
  }, [path, url]);

  return (
    <nav aria-label="Main" className="fixed inset-x-0 bottom-0 z-10 mx-auto max-w-(--app-width) border-t border-line bg-surface pb-[env(safe-area-inset-bottom)]">
      <ul className="flex h-(--tabs-height)">
        {TABS.map((t) => (
          <li key={t.href} className="min-w-0 flex-1">
            <Link href={t.href} aria-current={active === t.href ? "page" : undefined}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                e.preventDefault();
                if (active === t.href) { // NAV-01
                  if (url === t.href) window.scrollTo({ top: 0, behavior: "smooth" }); else router.push(t.href);
                  return;
                }
                const place = memory.places.get(t.href);
                memory.restore = place?.y;
                router.push(place?.url ?? t.href, { scroll: !place });
              }}
              className={cx("flex h-full flex-col items-center justify-center gap-0.5 short:flex-row short:gap-1", active === t.href ? "font-semibold text-ink" : "text-muted")}>
              <span className={cx("flex w-full max-w-14 justify-center rounded-round py-1 transition-colors duration-150 short:w-auto short:px-1", active === t.href && "bg-haldi")}>
              <Icon name={t.icon} /></span>
              {/* Capped so five names still fit when text is enlarged. */}
              <span className="text-tab leading-tight">{t.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
/** Notices Back. It sits in the outermost layout, because it has to hear of it before the router changes the page. */
export function WatchBack() {
  useLayoutEffect(() => {
    const back = () => { memory.quietUntil = Date.now() + 1500; memory.popped = address() !== memory.last; };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);
  return null;
}
export const TabBar = () => <Suspense><Tabs /></Suspense>;

/** Goes back inside the app, or to `fallback` when the page was opened from a link. */
export function useBack(fallback: string) {
  const router = useRouter();
  return () => (canGoBack() ? router.back() : router.push(fallback));
}
/**
 * After saving on a screen that was opened from `path`: goes back there and shows the change, so that the finished
 * screen is not left behind for the phone's Back button to open again. Otherwise it opens `url` in its place.
 */
export function useReturnTo() {
  const router = useRouter();
  return (path: string, url: string) => {
    if (previousPath() !== path) { router.replace(url); return; }
    window.addEventListener("popstate", () => setTimeout(() => router.refresh()), { once: true });
    router.back();
  };
}
/** Jumps to a part of this page without adding a step for Back to undo. */
export const JumpLink = ({ to, children, ...rest }: Omit<ComponentProps<"a">, "href" | "onClick"> & { to: string }) => (
  <a {...rest} href={`#${to}`} onClick={(e) => { const part = document.getElementById(to); if (!part) return; e.preventDefault(); part.tabIndex = -1; part.focus({ preventScroll: true }); part.scrollIntoView({ block: "start" }); }}>{children}</a>
);
export const BackButton = ({ fallback }: { fallback: string }) => <IconButton icon="back" label="Back" onClick={useBack(fallback)} />;
export function Top({ title, back, children }: { title: string; back?: string; children?: ReactNode }) {
  return (
    <header className="sticky top-0 z-10 -mx-4 flex min-h-16 items-center gap-1 bg-surface px-2 py-1.5">
      {back ? <BackButton fallback={back} /> : <span className="w-2" />}
      <h1 className="min-w-0 flex-1 text-title font-semibold">{title}</h1>{children}
    </header>
  );
}

/** The top of a tab's first screen, with the way to the profile (PRD 4.1). */
export function TabTop({ title, children }: { title: ReactNode; children?: ReactNode }) {
  const { initial } = useAppInfo();
  return (
    <header className="pt-5">{/* With very large text the picture moves above the title, instead of squeezing it. */}<div className="flex flex-wrap-reverse items-end justify-end gap-3">
      <h1 className="max-w-full min-w-min flex-1 text-display font-semibold">{title}</h1>
      <Link href="/profile" aria-label="Your profile" className="flex size-11 shrink-0 items-center justify-center rounded-round bg-accent font-semibold text-on-accent">{initial}</Link>
    </div>{children}</header>
  );
}

/** X2: says so when the connection drops. Everything on screen stays. */
export function OfflineBar() {
  const [offline, setOffline] = useState(false), [tried, setTried] = useState(false);
  useEffect(() => {
    const check = () => { setOffline(!navigator.onLine); setTried(false); };
    check();
    window.addEventListener("online", check); window.addEventListener("offline", check);
    return () => { window.removeEventListener("online", check); window.removeEventListener("offline", check); };
  }, []);
  return (
    <div role="status" className="sticky top-0 z-20">
      {offline && (
        <div className="flex items-center gap-2 bg-accent px-4 py-1 text-on-accent"><Icon name="offline" className="size-5" /><p className="flex-1 py-2 text-small">{tried ? "Still no connection. " : "No connection. "}You can keep reading this page.</p>
          <button type="button" className="min-h-11 px-2 font-semibold underline outline-on-accent!" onClick={async () => { setTried(false); try { await fetch("/api/ping", { cache: "no-store" }); setOffline(false); } catch { setTried(true); } }}>Retry</button></div>
      )}
    </div>
  );
}

/** Tells the server which time zone to use for "today" and mealtimes. */
export function TimeZone({ known }: { known: string | undefined }) {
  const router = useRouter();
  useEffect(() => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!tz || tz === known) return;
    document.cookie = `fickle-tz=${encodeURIComponent(tz)}; path=/; max-age=31536000; samesite=lax`;
    router.refresh();
  }, [known, router]);
  return null;
}

/** Reports what was seen, for ranking and the pilot measures in PRD 13.3. Nothing else is tracked. */
export function Seen({ kind, recipes }: { kind: "shown" | "opened" | "kitchen_match" | "shopping_opened" | "search_empty"; recipes?: string[] }) {
  const key = JSON.stringify({ kind, recipes: recipes ?? [] });
  const sent = useRef("");
  useEffect(() => {
    if (sent.current === key) return;
    sent.current = key;
    void fetch("/api/seen", { method: "POST", body: key, headers: { "content-type": "application/json" }, keepalive: true }).catch(() => {});
  }, [key]);
  return null;
}

export interface AppInfo { days: { date: string; label: string }[]; meals: { value: string; label: string }[]; servings: number; today: string; initial: string }
const Info = createContext<AppInfo | null>(null);
export const AppInfoProvider = ({ value, children }: { value: AppInfo; children: ReactNode }) => <Info value={value}>{children}</Info>;
export const useAppInfo = () => { const i = useContext(Info); if (!i) throw new Error("App details are missing"); return i; };
