import { Top } from "@/ui/navigation";
import { ButtonLink, Notice } from "@/ui/parts";
import { RemoveSaved } from "./remove-saved";

/** R2: the only thing shown for a recipe the profile rules out. It is given no ingredients or steps (SAF-03). */
export const BlockedScreen = ({ v }: { v: { id: string; name: string; reasons: string[]; saved: boolean } }) => (
  <>
    <Top title={v.name} back="/" />
    <div className="mt-6 space-y-4">
      <Notice icon="shield"><h2 className="font-semibold">This recipe doesn’t fit your profile</h2><ul className="space-y-1">{v.reasons.map((r) => <li key={r}>{r}</li>)}</ul></Notice>
      <ButtonLink href="/profile" wide>Review my profile</ButtonLink><ButtonLink href="/discover?show=all" look="second" wide>See recipes that fit</ButtonLink>
      {v.saved && <RemoveSaved id={v.id} name={v.name} />}
    </div>
  </>
);
