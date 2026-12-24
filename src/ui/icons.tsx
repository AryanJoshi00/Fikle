/** Line icons on a 24 grid. Swap a path here to change an icon everywhere. */
const PATHS = {
  home: "M4 11l8-7 8 7v9h-5v-6H9v6H4z", search: "M11 4a7 7 0 105 12l4 4M11 4a7 7 0 015 12", kitchen: "M5 9h14l-1 11H6zM8 9V6a4 4 0 018 0v3",
  plan: "M5 6h14v14H5zM5 10h14M9 3v4M15 3v4", book: "M6 4h12v17l-6-4-6 4z", user: "M12 12a4 4 0 100-8 4 4 0 000 8zM4 21a8 8 0 0116 0",
  back: "M15 5l-7 7 7 7", next: "M9 5l7 7-7 7", close: "M6 6l12 12M18 6L6 18", more: "M12 6v.01M12 12v.01M12 18v.01", plus: "M12 5v14M5 12h14", minus: "M5 12h14",
  check: "M5 13l4 4L19 7", alert: "M12 4l9 16H3zM12 10v4M12 17v.01", shield: "M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z", list: "M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01",
  again: "M4 12a8 8 0 0114-5l2 2M20 4v5h-5M20 12a8 8 0 01-14 5l-2-2M4 20v-5h5", clock: "M12 3a9 9 0 100 18 9 9 0 000-18M12 7v5l3 2",
  filter: "M4 6h16M7 12h10M10 18h4", shuffle: "M4 7h3l10 10h3M4 17h3l3-3M14 10l3-3h3M18 5l2 2-2 2M18 15l2 2-2 2", out: "M14 4h6v6M20 4l-9 9M18 14v6H4V6h6", photo: "M4 5h16v14H4zM4 16l5-5 4 4 2-2 5 5M15 9v.01",
  offline: "M4 4l16 16M8 16a6 6 0 018 0M5 12a11 11 0 013-2M12 9c3 0 5 1 7 3M12 20v.01",
} as const;
export type IconName = keyof typeof PATHS;
export const ICON_NAMES = Object.keys(PATHS) as IconName[];
export function Icon({ name, filled = false, className = "size-6" }: { name: IconName; filled?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={`shrink-0 ${className}`} fill={filled ? "currentColor" : "none"} stroke="currentColor"
      strokeWidth={name === "more" ? 3 : 1.8} strokeLinecap="round" strokeLinejoin="round"><path d={PATHS[name]} /></svg>
  );
}
