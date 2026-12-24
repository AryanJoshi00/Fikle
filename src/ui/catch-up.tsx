"use client";
import { useEffect, useRef } from "react";

/**
 * On a slow phone a page can be tapped before its code has arrived. The tick or text then shows on screen,
 * but the app never heard about it. Once the page is ready, this repeats anything that differs from what the app knows,
 * so what is on screen is always what gets saved. Put one on every page with boxes to tick or type in.
 */
export function CatchUp() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    // Everything is noted first, because repeating one tick redraws the others.
    const repeat: (() => void)[] = [];
    for (const el of ref.current?.closest("main")?.querySelectorAll<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>("input, textarea, select") ?? []) {
      if (el instanceof HTMLSelectElement) {
        const chosen = el.value, known = [...el.options].find((o) => o.defaultSelected) ?? el.options[0];
        if (known && chosen !== known.value) repeat.push(() => { el.value = chosen; el.dispatchEvent(new Event("change", { bubbles: true })); });
      } else if (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio")) {
        // In a group of radio buttons only the newly chosen one matters.
        if (el.checked !== el.defaultChecked && (el.type === "checkbox" || el.checked)) repeat.push(() => { el.checked = el.defaultChecked; el.click(); });
      } else if (el.type !== "hidden" && el.value !== el.defaultValue) {
        const typed = el.value, kind = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement : HTMLInputElement;
        repeat.push(() => {
          el.value = el.defaultValue; // what the app knows
          Object.getOwnPropertyDescriptor(kind.prototype, "value")!.set!.call(el, typed); // what the person typed
          el.dispatchEvent(new Event("input", { bubbles: true }));
        });
      }
    }
    // One at a time, so that each one builds on the last.
    const next = () => { repeat.shift()?.(); if (repeat.length) setTimeout(next); };
    next();
  }, []);
  return <span ref={ref} hidden />;
}
