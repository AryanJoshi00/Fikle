import type { Metadata } from "next";
import { me } from "@/server/app";
import { Top } from "@/ui/navigation";
import { FeedbackForm } from "@/ui/screens/settings";

export const metadata: Metadata = { title: "Send feedback" };
/** M6 */
export default async function Feedback() { await me(); return <><Top title="Send feedback" back="/profile" /><FeedbackForm /></>; }
