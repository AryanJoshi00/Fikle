import type { Metadata } from "next";
import Link from "next/link";
import { FILTER_GROUPS, readBrowse, toggleFilter, writeBrowse, type Browse } from "@/domain/filter-url";
import { activeFilters, search } from "@/domain/search";
import { suggestible } from "@/domain/ranking";
import { CUISINES, CUISINE_WORD, MEALS, REGIONS, type CuisineKey } from "@/domain/vocabulary";
import { me } from "@/server/app";
import { rankedCard } from "@/server/views";
import { Icon } from "@/ui/icons";
import { Seen } from "@/ui/navigation";
import { ButtonLink, ChipLink, Empty, input, Section } from "@/ui/parts";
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
    <header className="pt-4">
      <h1 className="text-heading font-semibold">{searching ? (browse.q ? `Results for “${browse.q}”` : "Recipes") : "Discover"}</h1>
      <Link href={`/discover/search${browse.q ? `?q=${encodeURIComponent(browse.q)}` : ""}`} className={`${input} mt-4 flex items-center gap-2 text-muted`}><Icon name="search" className="size-5" />{browse.q ? "Change search" : "Search recipes, ingredients or cuisines"}</Link>
      <div className="mt-3 flex flex-wrap gap-2"><FilterButton key={writeBrowse(browse)} browse={browse} active={active} />
        {searching && <ButtonLink look="second" href={link({ ...browse, sort: browse.sort === "a_to_z" ? "recommended" : "a_to_z" })}>{browse.sort === "a_to_z" ? "Sorted A to Z" : "Sorted for you"}<span className="sr-only">. Change to {browse.sort === "a_to_z" ? "sorted for you" : "A to Z"}</span></ButtonLink>}</div>
    </header>
  );
  if (!searching) {
    // Only offer places that lead somewhere for this person.
    const visible = suggestible(d.person, x.catalogue, "discover");
    const has = (k: string) => visible.some((r) => r.region === k || r.cuisine === k);
    const chips = (keys: string[]) => <div className="flex flex-wrap gap-2">{keys.filter(has).map((k) => <ChipLink key={k} href={link({ filters: { cuisine: [k as CuisineKey] } })}>{CUISINE_WORD[k as CuisineKey]}</ChipLink>)}</div>;
    return (
      <>{top}
        <ButtonLink href="/discover/surprise" icon="shuffle" wide className="mt-6 min-h-16">Surprise me</ButtonLink>
        <Section title="Browse by meal"><div className="flex flex-wrap gap-2">{MEALS.filter((k) => visible.some((r) => r.meals.includes(k))).map((k) => <ChipLink key={k} href={link({ filters: { meal: [k] } })}>{cap(k)}</ChipLink>)}</div></Section>
        <Section title="Indian regions">{chips(Object.keys(REGIONS))}</Section>
        <Section title="Around the world">{chips(Object.keys(CUISINES).filter((c) => c !== "Indian"))}</Section>
        <ButtonLink href="/discover?show=all" look="second" wide className="mt-8">See all recipes</ButtonLink>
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
          <Link href={link({ ...browse, filters: {} })} className="px-2 py-2.5 underline underline-offset-4">Clear all</Link>
        </div>
      )}
      <p role="status" className="mt-5 mb-3 text-muted">{r.results.length} recipe{r.results.length === 1 ? "" : "s"}{r.hiddenMessage && `. ${r.hiddenMessage}.`}</p>
      {none ? <><Empty title={none.message} action={<ButtonLink href={fix!}>{none.action}</ButtonLink>} /><Seen kind="search_empty" /></> : <><h2 className="sr-only">Recipes found</h2><CardList cards={r.results.map((c) => rankedCard(c, m))} /></>}
    </>
  );
}
