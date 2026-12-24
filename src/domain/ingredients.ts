import { ALLERGENS, type Allergen, type Trait } from "./vocabulary.ts";

export type AllergenStatus = "contains" | "may_contain" | "unknown" | "not_listed";
export type IngredientKind = "basic" | "staple" | "normal";

/** What is written in data/ingredients.ts. Allergens and traits of `madeFrom` are inherited. */
export interface IngredientInput {
  id: string;
  name: string;
  aliases: string[];
  category: string;
  kind: IngredientKind;
  traits: Trait[];
  /** Food groups present in some brands or versions. Treated as present. */
  mayTraits: Trait[];
  contains: Allergen[];
  /** Commonly varies by brand or recipe. Factory cross-contact is covered by the page notice (SAF-09). */
  mayContain: Allergen[];
  /** Not established. Blocks people with that allergy. */
  unknown: Allergen[];
  madeFrom: string[];
  /** Ingredients often found in ready-made versions. Someone avoiding one of them is warned with "May contain". */
  mayInclude?: string[];
  /** The label rarely says which species or type was used, so an allergy to any one kind blocks it. */
  unnamedKind?: boolean;
  /** Having this also counts as having the more general ingredient, e.g. basmati for rice. */
  varietyOf?: string;
  /** Only a verified figure (SHP-03). Without it, weight and volume are never converted. */
  gramsPerMl?: number;
  /** Sold by volume, so the shopping list shows ml. */
  liquid?: boolean;
  note?: string;
}

export interface Ingredient extends Omit<IngredientInput, "traits" | "mayTraits" | "contains" | "mayContain" | "unknown"> {
  allTraits: ReadonlySet<Trait>;
  certainTraits: ReadonlySet<Trait>;
  allergens: ReadonlyMap<Allergen, AllergenStatus>;
  /** This ingredient plus everything it is made from. */
  sources: ReadonlySet<string>;
  /** What ready-made versions may include, with everything those are made from. */
  possibleSources: ReadonlySet<string>;
}

export const normalise = (s: string): string =>
  s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}\p{M}\p{N}]+/gu, " ").trim();

export class IngredientList {
  readonly #byId = new Map<string, Ingredient>();
  readonly #byName = new Map<string, string>();

  constructor(rows: readonly IngredientInput[]) {
    const raw = new Map<string, IngredientInput>();
    for (const r of rows) {
      if (raw.has(r.id)) throw new Error(`Duplicate ingredient id: ${r.id}`);
      raw.set(r.id, r);
    }
    for (const r of rows) {
      if (r.varietyOf && !raw.has(r.varietyOf)) throw new Error(`${r.id} is a variety of unknown ingredient ${r.varietyOf}`);
      this.#byId.set(r.id, resolve(r, raw));
    }
    for (const r of rows) {
      for (const n of [r.name, r.id, ...r.aliases]) {
        const key = normalise(n);
        const owner = this.#byName.get(key);
        if (owner && owner !== r.id) throw new Error(`"${n}" names both ${owner} and ${r.id}`);
        this.#byName.set(key, r.id);
      }
    }
  }

  get(id: string): Ingredient | undefined { return this.#byId.get(id); }
  all(): Ingredient[] { return [...this.#byId.values()]; }
  /** Exact match on a name or other name. PRO-02 relies on this returning undefined when unsure. */
  findByName(text: string): Ingredient | undefined {
    const id = this.#byName.get(normalise(text));
    return id ? this.#byId.get(id) : undefined;
  }
}

function resolve(row: IngredientInput, raw: ReadonlyMap<string, IngredientInput>): Ingredient {
  const sources = new Set<string>();
  const possibleSources = new Set<string>();
  const visit = (id: string, path: string[], into: Set<string>): void => {
    if (path.includes(id)) throw new Error(`Circular madeFrom: ${[...path, id].join(" > ")}`);
    if (!raw.has(id)) throw new Error(`${row.id} is made from unknown ingredient ${id}`);
    into.add(id);
    for (const s of raw.get(id)!.madeFrom) visit(s, [...path, id], into);
  };
  visit(row.id, [], sources);
  const parts = [...sources].map((id) => raw.get(id)!);
  for (const p of parts) for (const id of p.mayInclude ?? []) visit(id, [], possibleSources);
  const certainTraits = new Set(parts.flatMap((p) => p.traits));
  const allTraits = new Set([...certainTraits, ...parts.flatMap((p) => p.mayTraits)]);
  const allergens = new Map<Allergen, AllergenStatus>();
  for (const a of ALLERGENS) {
    allergens.set(a,
      parts.some((p) => p.contains.includes(a)) ? "contains"
        : parts.some((p) => p.mayContain.includes(a)) ? "may_contain"
          : parts.some((p) => p.unknown.includes(a)) ? "unknown" : "not_listed");
  }
  const { traits: _t, mayTraits: _m, contains: _c, mayContain: _mc, unknown: _u, ...rest } = row;
  return { ...rest, unnamedKind: parts.some((p) => p.unnamedKind), allTraits, certainTraits, allergens, sources, possibleSources };
}
