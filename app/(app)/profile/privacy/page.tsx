import type { Metadata } from "next";
import { me, pilotContact } from "@/server/app";
import { ConsentText } from "@/ui/consent-text";
import { Top } from "@/ui/navigation";
import { Section } from "@/ui/parts";
import { APP_VERSION } from "@/version";

export const metadata: Metadata = { title: "Privacy and about" };
/** M7 */
export default async function Privacy() {
  await me();
  return (
    <>
      <Top title="Privacy and about" back="/profile" />
      <div className="mt-6"><ConsentText contact={pilotContact()} /></div>
      <Section title="About"><p>Fickle helps you find meals that fit your taste, kitchen and day. Version {APP_VERSION}.</p><p className="mt-2 text-small text-muted">Nutrition is estimated from US Department of Agriculture FoodData Central figures.</p></Section>
    </>
  );
}
