"use client";
import { Problem } from "@/ui/problem";

export default function Failed({ error, retry }: { error: Error; retry: () => void }) { return <Problem error={error} retry={retry} />; }
