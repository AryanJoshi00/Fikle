"use client";
import { useEffect, useState } from "react";
import type { Card } from "@/server/views";
import { ICON_NAMES, Icon } from "@/ui/icons";
import { useMessages } from "@/ui/messages";
import { Top } from "@/ui/navigation";
import { Button, Choice, Choices, ChipButton, DietTag, Empty, Field, FieldError, IconButton, input, Loading, Notice, Reason, Row, Section, Tag } from "@/ui/parts";
import { Problem } from "@/ui/problem";
import { CardList, CardStrip, RecipeCard } from "@/ui/recipes";
import { Sheet } from "@/ui/sheet";
import { Servings } from "@/ui/stepper";

const COLOURS = [["page", "bg-page"], ["surface", "bg-surface"], ["soft", "bg-soft"], ["tint", "bg-tint"], ["line", "bg-line"], ["edge", "bg-edge"], ["ink", "bg-ink"], ["muted", "bg-muted"], ["accent", "bg-accent"], ["on-accent", "bg-on-accent"], ["haldi", "bg-haldi"], ["haldi-soft", "bg-haldi-soft"], ["leaf", "bg-leaf"], ["leaf-soft", "bg-leaf-soft"], ["danger", "bg-danger"], ["danger-soft", "bg-danger-soft"]] as const;
const TEXT = [["display", "text-display"], ["heading", "text-heading"], ["title", "text-title"], ["body", "text-body"], ["small", "text-small"], ["tab", "text-tab"]] as const;
const CORNERS = [["small", "rounded-small"], ["control", "rounded-control"], ["card", "rounded-card"], ["sheet", "rounded-sheet"], ["round", "rounded-round"]] as const;
/** Shows what a style is set to now, so it can be compared with Figma. */
const useValues = () => {
  const [values, set] = useState<(name: string) => string>(() => () => "");
  useEffect(() => { const s = getComputedStyle(document.documentElement); set(() => (n: string) => s.getPropertyValue(n).trim()); }, []);
  return values;
};

export function DesignScreen({ cards }: { cards: Card[] }) {
  const value = useValues(), { say } = useMessages(), [open, setOpen] = useState(false), [n, setN] = useState(2);
  return (
    <>
      <Top title="Design pieces" back="/profile" />
      <p className="mt-4">Every shared piece of Fickle, drawn with the values in app/theme.css. Only the test copy has this page.</p>
      <Section title="Colours"><ul className="grid grid-cols-2 gap-3">{COLOURS.map(([name, look]) => <li key={name}><span className={`block h-12 rounded-control border border-edge ${look}`} /><span className="font-semibold">{name}</span> <span className="text-small text-muted">{value(`--color-${name}`)}</span></li>)}</ul></Section>
      <Section title="Text">{TEXT.map(([name, look]) => <p key={name} className={look}>{name}: Paneer bhurji, ½ cup, 20 min</p>)}<p className="text-muted">muted: secondary text</p><p className="font-semibold text-danger">danger: errors and removals</p></Section>
      <Section title="Corners"><ul className="flex flex-wrap gap-3">{CORNERS.map(([name, look]) => <li key={name} className={`flex h-16 w-20 items-center justify-center border border-edge bg-soft text-small ${look}`}>{name}</li>)}</ul></Section>
      <Section title="Buttons"><div className="space-y-2">
        <Button wide>Main</Button><Button wide look="second">Second</Button><Button wide look="quiet">Quiet</Button><Button wide look="danger">Remove</Button><Button wide look="haldi">Haldi</Button>
        <div className="flex flex-wrap gap-2"><Button busy>Saving</Button><Button disabled>Off</Button><Button look="second" icon="plus">With icon</Button><IconButton icon="book" label="Save, off" /><IconButton icon="book" filled label="Save, on" /></div>
      </div></Section>
      <Section title="Choices">
        <Choices legend="Pick any">{["Chosen", "Not chosen"].map((t, i) => <Choice key={t} type="checkbox" defaultChecked={!i}>{t}</Choice>)}<Choice type="checkbox" disabled>Off</Choice></Choices>
        <div className="mt-4"><Choices legend="Pick one" stacked><Choice type="radio" name="one" card defaultChecked hint="With a short explanation">Chosen card</Choice><Choice type="radio" name="one" card hint="With a short explanation">Other card</Choice></Choices></div>
        <div className="mt-4 flex flex-wrap items-center gap-2"><ChipButton>Chip</ChipButton><ChipButton remove>Removable</ChipButton><Tag>Tag</Tag><Tag tone="leaf">Done</Tag><Tag tone="haldi">Notice</Tag><DietTag>Vegetarian</DietTag><DietTag>Contains egg</DietTag><DietTag>Contains meat</DietTag><Reason>Uses 5 ingredients you have</Reason></div>
      </Section>
      <Section title="Fields"><div className="space-y-4"><Field label="Label" hint="A short hint"><input className={input} placeholder="Placeholder" /></Field><Field label="List"><select className={input}><option>First choice</option></select></Field><FieldError>What went wrong, and how to fix it.</FieldError><Servings value={n} onChange={setN} /></div></Section>
      <Section title="Notices"><div className="space-y-3"><Notice><p>Something to know.</p></Notice><Notice icon="shield"><p>Something about safety.</p></Notice></div></Section>
      <Section title="Recipe card, large">{cards[0] && <RecipeCard card={cards[0]} look="lead" />}</Section>
      <Section title="Recipe cards, sideways"><CardStrip cards={cards} /></Section>
      <Section title="Recipe cards, list"><CardList cards={cards} /></Section>
      <Section title="List rows"><ul><Row><p className="flex-1 py-2">Tomatoes</p><Button look="second">Add</Button></Row><Row><p className="flex-1 py-2">Rice</p><span className="text-small text-muted">At home</span></Row></ul></Section>
      <Section title="Pop-ups"><div className="flex flex-wrap gap-2"><Button look="second" aria-haspopup="dialog" onClick={() => setOpen(true)}>Open a sheet</Button><Button look="second" onClick={() => say({ text: "Saved to Cookbook", action: { label: "Undo", run: () => {} } })}>Show a message</Button></div></Section>
      <Section title="Nothing here"><Empty title="No saved recipes yet" action={<Button>Find recipes</Button>}>Save a recipe and it will be listed here.</Empty></Section>
      <Section title="Something went wrong"><Problem error={undefined} retry={() => {}} /></Section>
      <Section title="Loading"><Loading /></Section>
      <Section title="Icons"><ul className="flex flex-wrap gap-4">{ICON_NAMES.map((i) => <li key={i} className="w-16 text-center text-small"><Icon name={i} className="mx-auto size-6" />{i}</li>)}</ul></Section>
      <Sheet open={open} onClose={() => setOpen(false)} title="A sheet"><p>Everything that pops up uses this.</p><Button wide className="mt-4" >Main action</Button></Sheet>
    </>
  );
}
