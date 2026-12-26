import type { Metadata } from "next";
import { ButtonLink, Empty } from "@/ui/parts";

export const metadata: Metadata = { title: "Page not found" };
/** X4 */
export default function NotFound() {
  return <main className="px-4"><h1 className="sr-only">Page not found</h1><Empty title="We can’t find that page" action={<ButtonLink href="/">Go to Home</ButtonLink>}>The link may be old, or typed incorrectly.</Empty></main>;
}
