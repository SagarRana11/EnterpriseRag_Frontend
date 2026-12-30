const PATHS = {
  home: "M3.5 10.5 12 4l8.5 6.5V19a1 1 0 0 1-1 1H15v-5.5H9V20H4.500a1 1 0 0 1-1-1z",
  ask: "M4 5.500h16v11H11L6.5 20v-3.500H4zM8 9.500h8M8 12.500h5",
  search: "M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5 20.5 20.5",
  upload: "M12 15.500V4.500M7.5 9 12 4.5 16.5 9M4.5 15.500v4h15v-4",
  drive: "M3.5 6.500h6l2 2.500h9v10h-17z",
  departments: "M9 4.5h6v4.5H9zM3.5 15h6v4.5h-6zM14.5 15h6v4.5h-6zM12 9v3M6.5 15v-3h11v3",
  evaluation: "M4 19.500h16M7 16v-4.500M12 16V5M17 16V8.500",
  shield:
    "M12 3.5 5 6v5.500c0 4.500 3 7.500 7 9 4-1.500 7-4.500 7-9V6zM9 11.5l2.200 2.200L15.200 9.500",
  review: "M6 3.500h8.500L18.500 7.500v13H6zM9.500 13l2 2 3.500-4",
  lock: "M6 10.5h12v9H6zM8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5",
  sun: "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2.500v2M12 19.500v2M2.5 12h2M19.5 12h2M5.300 5.300l1.400 1.400M17.300 17.300l1.400 1.400M5.300 18.700l1.400-1.400M17.300 6.700l1.400-1.400",
  moon: "M20 14.500A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.500z",
  menu: "M4 7h16M4 12h16M4 17h16",
  close: "M6 6l12 12M18 6 6 18",
  signOut: "M14 4.500H5.500v15H14M10.5 12h10M17 8.500l3.5 3.5-3.5 3.5",
  arrowUp: "M12 19V5.500M6.5 11 12 5.500l5.5 5.5",
  chevron: "M9 6l6 6-6 6",
  back: "M15 6l-6 6 6 6",
  check: "M5 12.500l4.5 4.500L19 7.5",
  alert: "M12 4 2.800 19.500h18.400zM12 10v4.500M12 17v.2",
  clock: "M12 20.500a8.5 8.5 0 1 0 0-17 8.5 8.5 0 0 0 0 17zM12 7.500V12l3 2",
  minus: "M6 12h12",
  copy: "M8.5 8.500h11v11h-11zM15.5 8.500v-4h-11v11h4",
  steps:
    "M6 7.500a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM6 20.500a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM6 7.500v9M11 5.500h9M11 18.500h9M11 12h6",
  plus: "M12 5v14M5 12h14",
  grid: "M4.5 4.500h6v6h-6zM13.5 4.500h6v6h-6zM4.5 13.500h6v6h-6zM13.5 13.500h6v6h-6z",
  list: "M4.5 6.500h15M4.5 12h15M4.5 17.500h15",
  sync: "M19.5 11A7.5 7.5 0 0 0 6 7.500L4.5 9M4.5 4.500V9H9M4.5 13A7.5 7.5 0 0 0 18 16.500l1.5-1.500M19.5 19.500V15H15",
  thumbUp:
    "M4 10.5h3.5v9H4zM7.5 10.5 11 3.5a2.2 2.2 0 0 1 2.2 2.2V9h5a1.8 1.8 0 0 1 1.8 2.1l-1.1 6.9a1.8 1.8 0 0 1-1.8 1.5H7.5",
  thumbDown:
    "M20 13.5h-3.5v-9H20zM16.5 13.5 13 20.5a2.2 2.2 0 0 1-2.2-2.2V15h-5A1.8 1.8 0 0 1 4 12.9L5.1 6a1.8 1.8 0 0 1 1.8-1.5h9.6",
  users:
    "M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 19.5a6.5 6.5 0 0 1 13 0M15.5 4.8a3.5 3.5 0 0 1 0 6.4M18 14a6.5 6.5 0 0 1 3.5 5.5",
  download: "M12 4.500v11M7.5 11l4.5 4.5 4.5-4.500M4.5 19.500h15",
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      style={{ flexShrink: 0 }}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
