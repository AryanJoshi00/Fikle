import type { Metadata } from "next";
import Link from "next/link";
import { FILTER_GROUPS, readBrowse, toggleFilter, writeBrowse, type Browse } from "@/domain/filter-url";
import { activeFilters, moodsOf, search } from "@/domain/search";
import { suggestible } from "@/domain/ranking";
import { fitsTime } from "@/domain/timing";
import { CUISINES, CUISINE_WORD, MEALS, MOOD_NAME, MOODS, TIME_NAME, TIMES, REGIONS, type CuisineKey } from "@/domain/vocabulary";
import { me } from "@/server/app";
import type { Recipe } from "@/domain/recipe";
import { pictureOf, rankedCard } from "@/server/views";
import { Icon } from "@/ui/icons";
import { Seen, TabTop } from "@/ui/navigation";
import { ButtonLink, ChipLink, cx, Empty, Photo, SearchLink, Section, textLink } from "@/ui/parts";
import { CardList } from "@/ui/recipes";
import { FilterButton } from "@/ui/screens/discover";

export const metadata: Metadata = { title: "Discover" };
const link = (b: Partial<Browse>) => `/discover?${writeBrowse({ q: "", filters: {}, sort: "recommended", ...b }) || "show=all"}`;
const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1);

/** D1 with nothing chosen, D3 with a search or filters. */
export default async function Discover({ searchParams }: PageProps<"/discover">) {
  const m = await me(), { x, d } = m, params = await searchParams, browse = readBrowse(params);
  const active = activeFilters(browse.filters), searching = Boolean(browse.q || active || browse.sort === "a_to_z" || params["show"]);
  const top = (
    <TabTop title={searching ? (browse.q ? `Results for “${browse.q}”` : "Recipes") : "Discover"}>
      <div className="mt-5"><SearchLink href={`/discover/search${browse.q ? `?q=${encodeURIComponent(browse.q)}` : ""}`}>{browse.q ? "Change search" : "Search recipes, ingredients or cuisines"}</SearchLink></div>
      <div className="mt-3 flex flex-wrap gap-2"><FilterButton key={writeBrowse(browse)} browse={browse} active={active} />
        {searching && <ButtonLink look="second" href={link({ ...browse, sort: browse.sort === "a_to_z" ? "recommended" : "a_to_z" })}>{browse.sort === "a_to_z" ? "Sorted A to Z" : "Sorted for you"}<span className="sr-only">. Change to {browse.sort === "a_to_z" ? "sorted for you" : "A to Z"}</span></ButtonLink>}</div>
    </TabTop>
  );
  if (!searching) {
    // Only offer places that lead somewhere for this person.
    const visible = suggestible(d.person, x.catalogue, "discover");
    // Each picture is a dish that fits this person, and is used once.
    const used = new Set<string>(), pictureFor = (xs: Recipe[]) => { const r = xs.find((y) => !used.has(y.id)) ?? xs[0]!; used.add(r.id); return pictureOf(r); };
    const teaser = visible.filter((r) => r.dishType === "main").slice(0, 3).map(pictureOf);
    const places = (keys: string[]) => (
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] gap-x-3 gap-y-5">{keys.map((k) => [k, visible.filter((r) => r.region === k || r.cuisine === k)] as const).filter(([, xs]) => xs.length).map(([k, xs]) => (
        <li key={k}><Link href={link({ filters: { cuisine: [k as CuisineKey] } })} className="block text-center"><Photo of={pictureFor(xs)} zoom width="8rem" className="mx-auto aspect-square w-full max-w-32 rounded-round" /><span className="mt-2 block leading-tight font-semibold">{CUISINE_WORD[k as CuisineKey]}</span><span className="block text-small text-muted">{xs.length} recipe{xs.length === 1 ? "" : "s"}</span></Link></li>))}</ul>
    );
    return (
      <>{top}
        <Link href="/discover/surprise" className="@container relative mt-6 flex min-h-32 items-center overflow-hidden rounded-card bg-accent p-5 text-on-accent transition-transform duration-100 active:scale-[0.98]">
          <span className="relative z-1 @2xs:max-w-[55%]"><span className="block text-heading font-semibold">Surprise me</span><span className="mt-1 block">One dish, picked for you</span></span>
          <span aria-hidden="true" className="hidden @2xs:block">{teaser.map((p, i) => <Photo key={p.art} of={p} zoom width="8rem" className={cx("absolute! size-28 rounded-round border-4 border-accent", ["-top-7 right-12", "top-8 -right-10", "-bottom-16 right-9"][i])} />)}</span>
        </Link>
        <Section title="Explore by mood"><ul className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-3">{MOODS.map((k) => [k, visible.filter((r) => moodsOf(r).includes(k))] as const).filter(([, xs]) => xs.length).map(([k, xs]) => (
          <li key={k}><Link href={link({ filters: { mood: [k] } })} className="flex min-h-20 items-center gap-2 rounded-card bg-tint p-2 transition-transform duration-100 active:scale-[0.98]"><Photo of={pictureFor(xs)} zoom width="3rem" className="size-12 rounded-round" /><span className="min-w-0 leading-tight font-semibold">{MOOD_NAME[k]}</span></Link></li>))}</ul></Section>
        <Section title="Explore by time"><p className="-mt-2 mb-3 text-muted">From start to finish, with any soaking or resting counted.</p>
          <ul className="grid grid-cols-1 gap-x-8 sm:grid-cols-2">{TIMES.map((k) => [k, visible.filter((r) => fitsTime(r, k)).length] as const).filter(([, n]) => n).map(([k, n]) => (
            <li key={k}><Link href={link({ filters: { time: [k] } })} className="flex min-h-14 items-center gap-3 border-b border-line py-2"><Icon name="clock" className="size-5 text-accent" /><span className="min-w-0 flex-1 font-semibold">{TIME_NAME[k]}</span><span className="text-small text-muted">{n} recipe{n === 1 ? "" : "s"}</span><Icon name="next" className="size-5 text-muted" /></Link></li>))}</ul></Section>
        <Section title="Browse by meal"><ul className="no-bar -mx-4 flex gap-3 overflow-x-auto px-4 py-1">{MEALS.map((k) => [k, visible.filter((r) => r.meals.includes(k)).sort((a, b) => Number(b.dishType === "main") - Number(a.dishType === "main"))] as const).filter(([, xs]) => xs.length).map(([k, xs]) => (
          <li key={k} className="w-28 shrink-0"><Link href={link({ filters: { meal: [k] } })} className="block"><Photo of={pictureFor(xs)} zoom width="7rem" className="aspect-square w-full rounded-card" /><span className="mt-2 block font-semibold">{cap(k)}</span></Link></li>))}</ul></Section>
        <Section title="Indian regions">{places(Object.keys(REGIONS))}</Section>
        <Section title="Around the world">{places(Object.keys(CUISINES).filter((c) => c !== "Indian"))}</Section>
        <ButtonLink href="/discover?show=all" look="second" wide className="mt-10">See all recipes</ButtonLink>
      </>
    );
  }
  const r = search(d.person, x.catalogue, browse.q, browse.filters, browse.sort), none = r.nothingFound;
  const fix = none && { search: link({ ...browse, q: "" }), filters: link({ ...browse, filters: {} }), profile: "/discover?show=all" }[none.cause];
  return (
    <>{top}
      {active > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {FILTER_GROUPS.flatMap((g) => ((browse.filters[g.id] ?? []) as string[]).map((v) => { const label = g.options.find((o) => o.value === v)!.label; return (
            <ChipLink key={g.id + v} href={link({ ...browse, filters: toggleFilter(browse.filters, g.id, v) })} aria-label={`Remove filter: ${label}`}>{label}<Icon name="close" className="size-4" /></ChipLink>); }))}
          <Link href={link({ ...browse, filters: {} })} className={cx(textLink, "px-2")}>Clear all</Link>
        </div>
      )}
      <p role="status" className="mt-5 mb-4 text-muted">{r.results.length} recipe{r.results.length === 1 ? "" : "s"}{r.hiddenMessage && `. ${r.hiddenMessage}.`}</p>
      {none ? <><Empty title={none.message} action={<ButtonLink href={fix!}>{none.action}</ButtonLink>} /><Seen kind="search_empty" /></> : <><h2 className="sr-only">Recipes found</h2><CardList cards={r.results.map((c) => rankedCard(c, m))} /></>}
    </>
  );
}
