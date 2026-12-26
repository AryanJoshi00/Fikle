import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Icon, type IconName } from "./icons";

/** The shared pieces. Screens are built only from these, so restyling one updates it everywhere. */
export const cx = (...xs: (string | false | null | undefined)[]) => xs.filter(Boolean).join(" ");

const BUTTON = {
  main: "bg-accent text-on-accent", second: "bg-tint text-accent", quiet: "bg-transparent text-accent underline underline-offset-4",
  danger: "bg-danger-soft text-danger", haldi: "bg-haldi text-ink",
} as const;
export type ButtonLook = keyof typeof BUTTON;
const button = (look: ButtonLook, wide: boolean) =>
  cx("inline-flex min-h-12 max-w-full items-center justify-center gap-2 rounded-control px-5 py-2.5 text-center font-semibold transition-transform duration-100 active:scale-[0.98] disabled:opacity-60 disabled:active:scale-100", BUTTON[look], wide && "w-full");

export function Button({ look = "main", wide = false, busy = false, icon, className, children, disabled, ...rest }:
  ComponentProps<"button"> & { look?: ButtonLook; wide?: boolean; busy?: boolean; icon?: IconName }) {
  // While busy the button keeps focus and simply ignores more taps.
  return (
    <button type="button" {...rest} disabled={disabled} aria-disabled={busy || undefined} className={cx(button(look, wide), busy && "opacity-60", className)}
      onClick={busy ? (e) => e.preventDefault() : rest.onClick}>
      {icon && <Icon name={icon} className="size-5" />}{children}
    </button>
  );
}
export function ButtonLink({ look = "main", wide = false, icon, className, children, ...rest }: ComponentProps<typeof Link> & { look?: ButtonLook; wide?: boolean; icon?: IconName }) {
  return <Link {...rest} className={cx(button(look, wide), className)}>{icon && <Icon name={icon} className="size-5" />}{children}</Link>;
}
export function IconButton({ icon, label, filled, className, ...rest }: Omit<ComponentProps<"button">, "aria-label"> & { icon: IconName; label: string; filled?: boolean }) {
  return (
    <button type="button" {...rest} aria-label={label} className={cx("inline-flex size-11 shrink-0 items-center justify-center rounded-round transition-transform duration-100 active:scale-90", className)}>
      <Icon name={icon} filled={filled ?? false} />
    </button>
  );
}
/** A link or button in words only, at the end of a heading or a row. */
export const textLink = "inline-flex min-h-11 items-center font-semibold text-accent underline underline-offset-4";

const chip = "inline-flex min-h-11 max-w-full items-center gap-2 rounded-round px-4 py-2";
/** A choice that stays chosen. Uses a real checkbox or radio, so keyboards and screen readers work. */
export function Choice({ children, hint, card = false, ...rest }: Omit<ComponentProps<"input">, "className"> & { type: "checkbox" | "radio"; hint?: string; card?: boolean }) {
  return (
    <label className={cx("relative", card ? "block" : "inline-block max-w-full")}>
      <input {...rest} className="peer absolute inset-0 size-full opacity-0" />
      <span className={cx(chip, "border border-edge bg-surface transition-colors duration-100", card && "w-full rounded-card! py-3.5", "peer-checked:border-accent peer-checked:bg-accent peer-checked:text-on-accent peer-disabled:opacity-60 [&_svg]:invisible peer-checked:[&_svg]:visible")}>
        <span className={cx("flex size-5 shrink-0 items-center justify-center border border-current", rest.type === "radio" ? "rounded-round" : "rounded-small")}><Icon name="check" className="size-4" /></span>
        <span className={cx("min-w-0 wrap-anywhere", !card && "pr-1")}><span className={cx(card && "font-semibold")}>{children}</span>{hint && <span className="block text-small">{hint}</span>}</span>
      </span>
    </label>
  );
}
export const Choices = ({ legend, hint, children, stacked = false, hideLegend = false, tight = false }: { legend: string; hint?: ReactNode; children: ReactNode; stacked?: boolean; hideLegend?: boolean; /** Short answers, such as numbers. */ tight?: boolean }) => (
  <fieldset className="min-w-0">
    <legend className={hideLegend ? "sr-only" : "text-title font-semibold"}>{legend}</legend>
    {hint && <p className="mt-1 text-muted">{hint}</p>}
    <div className={cx("mt-3 flex", stacked ? "flex-col gap-2" : "flex-wrap", tight ? "gap-1 [&_label>span]:gap-1.5 [&_label>span]:pr-1 [&_label>span]:pl-2" : "gap-2")}>{children}</div>
  </fieldset>
);
export const ChipLink = ({ children, className, ...rest }: ComponentProps<typeof Link>) => <Link {...rest} className={cx(chip, "bg-tint font-semibold text-accent", className)}>{children}</Link>;
export function ChipButton({ children, remove = false, className, ...rest }: ComponentProps<"button"> & { remove?: boolean }) {
  return <button type="button" {...rest} className={cx(chip, "bg-tint text-left text-ink transition-transform duration-100 active:scale-[0.97]", className)}>{children}{remove && <Icon name="close" className="size-4" />}</button>;
}

export const Tag = ({ children, tone = "plain" }: { children: ReactNode; tone?: "plain" | "leaf" | "haldi" }) => (
  <span className={cx("inline-block rounded-small px-2 py-0.5 text-small", tone === "leaf" ? "bg-leaf-soft font-semibold text-leaf" : tone === "haldi" ? "bg-haldi-soft text-ink" : "bg-soft text-ink")}>{children}</span>
);
/** The square mark printed on food packets in India: a dot for no meat or fish, a triangle otherwise. The words always go with it. */
export function DietTag({ children }: { children: string }) {
  const meat = /meat|fish/.test(children), egg = /egg/.test(children);
  return (
    <span className="inline-flex items-center gap-1.5 text-small">
      <svg viewBox="0 0 16 16" aria-hidden="true" className={cx("size-4 shrink-0", meat ? "text-danger" : egg ? "text-edge" : "text-leaf")} fill="none" stroke="currentColor" strokeWidth="1.6"><rect x="1" y="1" width="14" height="14" rx="2.5" />{meat ? <path d="M8 4.600L12 11.400H4z" fill="currentColor" strokeLinejoin="round" /> : <circle cx="8" cy="8" r="3.200" fill="currentColor" />}</svg>
      {children}
    </span>
  );
}
/** Why Fickle suggests something. Always marked the same way, like a highlighter pen. */
export const Reason = ({ children }: { children: ReactNode }) => <span className="rounded-small bg-haldi-soft box-decoration-clone px-1.5 py-0.5 text-small font-semibold">{children}</span>;

export function Notice({ children, icon = "alert", role }: { children: ReactNode; icon?: IconName; role?: "alert" | "status" }) {
  return <div role={role} className={cx("flex gap-3 rounded-card p-4", icon === "shield" ? "bg-leaf-soft" : "bg-haldi-soft")}><Icon name={icon} className={cx("size-6", icon === "shield" && "text-leaf")} /><div className="min-w-0 flex-1 space-y-2">{children}</div></div>;
}
export const FieldError = ({ id, children }: { id?: string; children: ReactNode }) => (
  <p id={id} role="alert" className="mt-2 flex gap-2 font-semibold text-danger empty:hidden">{children && <><Icon name="alert" className="size-5 mt-0.5" /><span>{children}</span></>}</p>
);

export const input = "min-h-12 w-full min-w-0 rounded-control border border-edge bg-surface px-4 py-2.5";
export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="block"><span className="font-semibold">{label}</span>{hint && <span className="block text-small text-muted">{hint}</span>}<span className="mt-1.5 block">{children}</span></label>;
}
/** Looks like a search field and opens the search screen. */
export const SearchLink = ({ href, children }: { href: string; children: ReactNode }) => (
  <Link href={href} className="flex min-h-12 items-center gap-3 rounded-round border border-edge px-4 py-2 text-muted"><Icon name="search" className="size-5 text-accent" /><span className="min-w-0">{children}</span></Link>
);

export function Section({ title, children, action, id }: { title: string; children: ReactNode; action?: ReactNode; id?: string }) {
  return (
    <section aria-label={title} id={id} className="mt-9">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3"><h2 className="text-title font-semibold">{title}</h2>{action}</div>
      {children}
    </section>
  );
}
export const Row = ({ children, className }: { children: ReactNode; className?: string }) => <li className={cx("flex items-center gap-2 border-b border-line py-1.5 last:border-0", className)}>{children}</li>;
/** Rows that lead to other screens. */
export function LinkRow({ href, icon, children }: { href: string; icon?: IconName; children: ReactNode }) {
  return <Link href={href} className="flex min-h-14 items-center gap-3 border-b border-line py-2 font-semibold">{icon && <Icon name={icon} className="size-6 text-accent" />}<span className="min-w-0 flex-1">{children}</span><Icon name="next" className="size-5 text-muted" /></Link>;
}

/** Rows of things to do, inside a sheet. */
export const MenuRow = ({ icon, filled = false, hint, danger = false, children, ...rest }: Omit<ComponentProps<"button">, "className" | "children"> & { icon: IconName; filled?: boolean; hint?: string; danger?: boolean; children: string }) => (
  <button type="button" {...rest} className={cx("flex min-h-14 w-full items-center gap-4 border-b border-line py-3 text-left last:border-0", danger && "text-danger")}><Icon name={icon} filled={filled} className={cx("size-6", !danger && "text-accent")} /><span className="min-w-0 flex-1"><span className="font-semibold">{children}</span>{hint && <span className="block text-small text-muted">{hint}</span>}</span></button>
);

/** One week, with arrows to the weeks beside it. */
export function WeekNav({ title, previous, next, children }: { title: string; previous?: string; next?: string; children: ReactNode }) {
  const arrow = (href: string | undefined, name: string, icon: IconName) => (href ? <Link className="flex size-11 shrink-0 items-center justify-center rounded-round bg-tint text-accent" aria-label={name} href={href}><Icon name={icon} /></Link> : <span className="size-11 shrink-0" />);
  return <div className="mt-3 flex items-center gap-2">{arrow(previous, "Previous week", "back")}<p className="min-w-0 flex-1 text-center"><span className="block font-semibold">{title}</span><span className="text-small text-muted">{children}</span></p>{arrow(next, "Next week", "next")}</div>;
}

/** The masala dabba. The mark of Fickle, and what fills a space with nothing in it yet. */
// eslint-disable-next-line @next/next/no-img-element
export const Dabba = ({ className }: { className?: string }) => <img src="/dishes/_dabba.svg" alt="" width={400} height={400} className={cx("aspect-square h-auto max-w-none", className)} />;

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return <div className="flex flex-col items-center px-4 py-14 text-center"><Dabba className="mb-5 w-32" /><p className="text-title font-semibold">{title}</p>{children && <div className="mt-2 text-muted">{children}</div>}{action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}</div>;
}

export interface Picture { photo: { src: string; small: string; alt: string } | null; art: string }
/** The photo of a dish, or its drawing until there is one. A fixed shape, so the page never jumps while it loads (QLT-08). */
export function Photo({ of, className, eager = false, width = "min(100vw, 480px)", zoom = false }: { of: Picture; className?: string; eager?: boolean; width?: string; /** Fills the shape with the dish itself. */ zoom?: boolean }) {
  const fill = cx("absolute inset-0 size-full object-cover", zoom && !of.photo && "scale-125"), loading = eager ? "eager" as const : "lazy" as const, first = eager ? { fetchPriority: "high" as const } : {};
  return (
    <div className={cx("relative shrink-0 overflow-hidden bg-tint", className)}>
      {/* eslint-disable @next/next/no-img-element */}
      {of.photo ? <img src={of.photo.src} srcSet={`${of.photo.small} 480w, ${of.photo.src} 1200w`} sizes={width} alt={of.photo.alt} loading={loading} {...first} className={fill} />
        : <img src={of.art} alt="" loading={loading} {...first} className={fill} />}
    </div>
  );
}

/** One loading picture for every screen (X1). */
export function Loading() {
  return (
    <div role="status" className="animate-pulse pt-5">
      <span className="sr-only">Loading</span>
      <div className="h-9 w-3/5 rounded-control bg-tint" /><div className="mt-5 h-12 rounded-round bg-soft" /><div className="mt-8 aspect-[5/4] rounded-card bg-tint" />
      {[0, 1].map((i) => <div key={i} className="mt-5 flex gap-4"><div className="size-24 shrink-0 rounded-card bg-tint" /><div className="flex-1 space-y-3 py-2"><div className="h-5 w-4/5 rounded-small bg-soft" /><div className="h-4 w-1/2 rounded-small bg-soft" /></div></div>)}
    </div>
  );
}
