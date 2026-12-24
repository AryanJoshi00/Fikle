import Link from "next/link";
import type { SummaryPart } from "@/domain/onboarding";
import { Icon } from "./icons";

/** The whole profile, safety answers first (ONB-04, SET-01). */
export function Summary({ parts, href }: { parts: SummaryPart[]; href: string }) {
  const group = (title: string, safety: boolean) => (
    <section aria-label={title} className="mt-6">
      <h2 className="flex items-center gap-2 text-title font-semibold">{safety && <Icon name="shield" />}{title}</h2>
      <ul className="mt-2 rounded-card border border-line">
        {parts.filter((p) => p.safety === safety).map((p) => (
          <li key={p.step} className="flex items-start gap-2 border-b border-line py-2 pr-1 pl-4 last:border-0">
            <div className="min-w-0 flex-1 py-2"><h3 className="font-semibold">{p.title}</h3>{p.lines.map((l) => <p key={l} className="text-muted">{l}</p>)}</div>
            <Link href={`${href}/${p.step}`} aria-label={`Edit ${p.title.toLowerCase()}`} className="flex min-h-11 items-center px-3 underline underline-offset-4">Edit</Link>
          </li>
        ))}
      </ul>
    </section>
  );
  return <>{group("What we hide", true)}{group("What we put first", false)}</>;
}
