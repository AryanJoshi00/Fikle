import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Icon, type IconName } from "./icons";

/** The shared pieces. Screens are built only from these, so restyling one updates it everywhere. */
export const cx = (...xs: (string | false | null | undefined)[]) => xs.filter(Boolean).join(" ");

const BUTTON = {
  main: "bg-accent text-on-accent border-accent", second: "bg-surface text-ink border-edge", quiet: "bg-transparent text-ink border-transparent underline underline-offset-4",
  danger: "bg-surface text-danger border-danger",
} as const;
export type ButtonLook = keyof typeof BUTTON;
const button = (look: ButtonLook, wide: boolean) =>
  cx("inline-flex min-h-11 max-w-full items-center justify-center gap-2 rounded-control border px-4 py-2 text-center font-semibold disabled:opacity-60", BUTTON[look], wide && "w-full");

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
    <button type="button" {...rest} aria-label={label} className={cx("inline-flex size-11 shrink-0 items-center justify-center rounded-round", className)}>
      <Icon name={icon} filled={filled ?? false} />
    </button>
  );
}

const chip = "inline-flex min-h-11 max-w-full items-center gap-2 rounded-round border border-edge bg-surface px-4 py-2";
/** A choice that stays chosen. Uses a real checkbox or radio, so keyboards and screen readers work. */
export function Choice({ children, hint, card = false, ...rest }: Omit<ComponentProps<"input">, "className"> & { type: "checkbox" | "radio"; hint?: string; card?: boolean }) {
  return (
    <label className={cx("relative", card ? "block" : "inline-block max-w-full")}>
      <input {...rest} className="peer absolute inset-0 size-full opacity-0" />
      <span className={cx(chip, card && "w-full rounded-card! py-3", "peer-checked:border-accent peer-checked:bg-accent peer-checked:text-on-accent [&_svg]:invisible peer-checked:[&_svg]:visible")}>
        <span className={cx("flex size-5 shrink-0 items-center justify-center border border-current", rest.type === "radio" ? "rounded-round" : "rounded-small")}><Icon name="check" className="size-4" /></span>
        <span className={cx("min-w-0 wrap-anywhere", !card && "pr-1")}><span className={cx(card && "font-semibold")}>{children}</span>{hint && <span className="block text-small">{hint}</span>}</span>
      </span>
    </label>
  );
}
export const Choices = ({ legend, hint, children, stacked = false, hideLegend = false }: { legend: string; hint?: ReactNode; children: ReactNode; stacked?: boolean; hideLegend?: boolean }) => (
  <fieldset className="min-w-0">
    <legend className={hideLegend ? "sr-only" : "text-title font-semibold"}>{legend}</legend>
    {hint && <p className="mt-1 text-muted">{hint}</p>}
    <div className={cx("mt-3 flex gap-2", stacked ? "flex-col" : "flex-wrap")}>{children}</div>
  </fieldset>
);
export const ChipLink = ({ children, ...rest }: ComponentProps<typeof Link>) => <Link {...rest} className={chip}>{children}</Link>;
export function ChipButton({ children, remove = false, ...rest }: ComponentProps<"button"> & { remove?: boolean }) {
  return <button type="button" {...rest} className={chip}>{children}{remove && <Icon name="close" className="size-4" />}</button>;
}

export const Tag = ({ children }: { children: ReactNode }) => <span className="inline-block rounded-control bg-soft px-2 py-0.5 text-small">{children}</span>;

export const Card = ({ children, className }: { children: ReactNode; className?: string }) => <div className={cx("rounded-card border border-line bg-surface p-4", className)}>{children}</div>;

export function Notice({ children, icon = "alert", role }: { children: ReactNode; icon?: IconName; role?: "alert" | "status" }) {
  return <div role={role} className="flex gap-3 rounded-card border border-edge bg-soft p-4"><Icon name={icon} /><div className="min-w-0 flex-1 space-y-2">{children}</div></div>;
}
export const FieldError = ({ id, children }: { id?: string; children: ReactNode }) => (
  <p id={id} role="alert" className="mt-2 flex gap-2 text-danger empty:hidden">{children && <><Icon name="alert" className="size-5 mt-0.5" /><span>{children}</span></>}</p>
);

export const input = "min-h-11 w-full min-w-0 rounded-control border border-edge bg-surface px-3 py-2";
export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="block"><span className="font-semibold">{label}</span>{hint && <span className="block text-small text-muted">{hint}</span>}<span className="mt-1 block">{children}</span></label>;
}

export function Section({ title, children, action, id }: { title: string; children: ReactNode; action?: ReactNode; id?: string }) {
  return (
    <section aria-label={title} id={id} className="mt-8">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3"><h2 className="text-title font-semibold">{title}</h2>{action}</div>
      {children}
    </section>
  );
}
export const Row = ({ children, className }: { children: ReactNode; className?: string }) => <li className={cx("flex items-center gap-2 border-b border-line py-1 last:border-0", className)}>{children}</li>;

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return <div className="my-8 rounded-card bg-soft px-6 py-10 text-center"><p className="text-title font-semibold">{title}</p>{children && <div className="mt-2 text-muted">{children}</div>}{action && <div className="mt-5 flex flex-wrap justify-center gap-2">{action}</div>}</div>;
}

/** A fixed shape, so the page never jumps while a photo loads (QLT-08). */
export function Photo({ photo, className, eager = false, width = "min(100vw, 480px)" }: { photo: { src: string; small: string; alt: string } | null; className?: string; eager?: boolean; width?: string }) {
  return (
    <div className={cx("relative flex items-center justify-center overflow-hidden bg-soft text-edge", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {photo ? <img src={photo.src} srcSet={`${photo.small} 480w, ${photo.src} 1200w`} sizes={width} alt={photo.alt} loading={eager ? "eager" : "lazy"} className="absolute inset-0 size-full object-cover" /> : <Icon name="photo" className="size-8" />}
    </div>
  );
}

/** One loading picture for every screen (X1). */
export function Loading() {
  return (
    <div role="status" className="animate-pulse p-4">
      <span className="sr-only">Loading</span>
      <div className="h-8 w-1/2 rounded-control bg-soft" /><div className="mt-6 h-48 rounded-card bg-soft" />
      {[0, 1, 2].map((i) => <div key={i} className="mt-4 h-20 rounded-card bg-soft" />)}
    </div>
  );
}
