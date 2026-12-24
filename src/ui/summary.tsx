import Link from "next/link";
import type { SummaryPart } from "@/domain/onboarding";
import { Icon } from "./icons";
import { cx, textLink } from "./parts";

/** The whole profile, safety answers first (ONB-04, SET-01). */
export function Summary({ parts, href }: { parts: SummaryPart[]; href: string }) {
  const group = (title: string, safety: boolean) => (
    <section aria-label={title} className={cx("mt-6 rounded-card px-4 pt-4 pb-1", safety ? "bg-leaf-soft" : "bg-haldi-soft")}>
      <h2 className="flex items-center gap-2 text-title font-semibold">{safety && <Icon name="shield" className="size-6 text-leaf" />}{title}</h2>
      <ul className="mt-1">
        {parts.filter((p) => p.safety === safety).map((p) => (
          <li key={p.step} className="flex items-start gap-2 border-b border-ink/10 py-1 last:border-0">
            <div className="min-w-0 flex-1 py-2"><h3 className="font-semibold">{p.title}</h3>{p.lines.map((l) => <p key={l} className="first-letter:uppercase">{l}</p>)}</div>
            <Link href={`${href}/${p.step}`} aria-label={`Edit ${p.title.toLowerCase()}`} className={cx(textLink, "min-w-11 justify-end pl-3")}>Edit</Link>
          </li>
        ))}
      </ul>
    </section>
  );
  return <>{group("What we hide", true)}{group("What we put first", false)}</>;
}
