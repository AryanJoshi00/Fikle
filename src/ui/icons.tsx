/** Line icons on a 24 grid. Swap a path here to change an icon everywhere. */
const PATHS = {
  home: "M3.5 11.500L12 4l8.5 7.500M6 9.500V20h12V9.500M10 20v-5.500h4V20", search: "M11 4.500a6.5 6.5 0 100 13 6.5 6.5 0 000-13M15.8 15.800L20.5 20.5",
  /* The masala dabba: a round tin of small round tins. */
  kitchen: "M12 3a9 9 0 100 18 9 9 0 000-18M12 10.200a1.8 1.8 0 100 3.6 1.8 1.8 0 000-3.600M12 6.200v.01M17 9.100v.01M17 14.900v.01M12 17.800v.01M7 14.900v.01M7 9.100v.01",
  plan: "M6.5 5.500h11a2 2 0 012 2v10a2 2 0 01-2 2h-11a2 2 0 01-2-2v-10a2 2 0 012-2M4.5 10h15M8.5 3.500v4M15.5 3.500v4", cookbook: "M12 7c-2-1.7-4.7-2.3-8-2v13c3.3-.3 6 .3 8 2 2-1.7 4.7-2.3 8-2V5c-3.3-.3-6 .3-8 2M12 7v13",
  book: "M7.5 4h9A1.5 1.5 0 0118 5.500V20l-6-4.500L6 20V5.500A1.5 1.5 0 017.5 4z", user: "M12 12a4 4 0 100-8 4 4 0 000 8zM4.5 20.500a7.5 7.5 0 0115 0",
  back: "M14.5 5.500L8 12l6.5 6.5", next: "M9.5 5.500L16 12l-6.5 6.5", down: "M6 9l6 6 6-6", close: "M6.5 6.500l11 11M17.5 6.500l-11 11", more: "M12 6v.01M12 12v.01M12 18v.01", plus: "M12 5.500v13M5.5 12h13", minus: "M5.5 12h13",
  check: "M5 13l4.5 4.500L19 7", alert: "M12 3.500a8.5 8.5 0 100 17 8.5 8.5 0 000-17M12 8v5M12 16v.01", shield: "M12 3.500l7 2.500v5.500c0 4.5-2.8 7.3-7 9-4.2-1.7-7-4.5-7-9V6zM9 12l2.2 2.200L15.2 10", list: "M10 6.500h10M10 12h10M10 17.500h10M4 6.500l1 1 1.8-2M4 12l1 1 1.8-2M4 17.500l1 1 1.8-2",
  again: "M4.5 12a7.5 7.5 0 0113-5l2 2M19.5 4.500V9H15M19.5 12a7.5 7.5 0 01-13 5l-2-2M4.5 19.500V15H9", clock: "M12 3.500a8.5 8.5 0 100 17 8.5 8.5 0 000-17M12 7.500V12l3 2",
  filter: "M4 7h9M17 7h3M4 17h3M11 17h9M15 5a2 2 0 100 4 2 2 0 000-4M9 15a2 2 0 100 4 2 2 0 000-4", shuffle: "M4 7h2.500c4.5 0 5.5 10 10 10H20M4 17h2.500c1.7 0 2.9-1.4 3.9-3M13.6 9.500c.8-1.4 1.7-2.5 2.9-2.500H20M17.5 4.500L20 7l-2.5 2.500M17.5 14.500L20 17l-2.5 2.5", out: "M14 4h6v6M20 4l-9 9M18 14v6H4V6h6",
  leave: "M10 4H5.500v16H10M14.5 8l4 4-4 4M18 12H9.5", chat: "M5.5 5h13A1.5 1.5 0 0120 6.500v9a1.5 1.5 0 01-1.5 1.500H11l-4.5 3.500V17h-1A1.5 1.5 0 014 15.500v-9A1.5 1.5 0 015.5 5z", hide: "M4 4l16 16M9.9 5.700A9.6 9.6 0 0112 5.500c4.5 0 7.7 3 9 6.500a11 11 0 01-2.5 3.700M6.3 7.500A11.2 11.2 0 003 12c1.3 3.5 4.5 6.5 9 6.5 1.5 0 2.9-.3 4.1-.9M10 10a2.9 2.9 0 004 4",
  settings: "M4 7.500h4M12 7.500h8M4 16.500h8M16 16.500h4M10 5.500a2 2 0 100 4 2 2 0 000-4M14 14.500a2 2 0 100 4 2 2 0 000-4", chilli: "M7 6.500C7.5 14 12 19 20 18.5 13 22 4 18 5 8.500zM5 8.500C5 7 6 6 7.5 6.300M6 6.500C6 5 5.5 4 4.5 3.5",
  offline: "M4 4l16 16M8.5 16a5.5 5.5 0 017 0M5 12a11 11 0 013.5-2.200M12.5 9c2.6.1 4.7 1.2 6.5 3M12 19.500v.01",
} as const;
export type IconName = keyof typeof PATHS;
export const ICON_NAMES = Object.keys(PATHS) as IconName[];
export function Icon({ name, filled = false, className = "size-6" }: { name: IconName; filled?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={`shrink-0 ${className}`} fill={filled ? "currentColor" : "none"} stroke="currentColor"
      strokeWidth={name === "more" ? 3 : name === "check" ? 2.4 : 1.9} strokeLinecap="round" strokeLinejoin="round"><path d={PATHS[name]} /></svg>
  );
}
