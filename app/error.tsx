"use client";
import { Problem } from "@/ui/problem";

export default function Failed({ retry }: { error: Error; retry: () => void }) { return <Problem retry={retry} />; }
