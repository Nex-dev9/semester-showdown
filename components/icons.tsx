const paths = {
  today: "M4 12a8 8 0 1 1 16 0 8 8 0 0 1-16 0M12 7.5V12l3 2",
  standings: "M5 20v-7h4v7M10 20V5h4v15M15 20v-10h4v10M3 20h18",
  progress: "M4 17l5-6 4 3 7-9M15 5h5v5",
  feed: "M5 6h14M5 12h14M5 18h9",
  settings: "M4 8h9M17 8h3M4 16h3M11 16h9M13 8a2 2 0 1 0 4 0 2 2 0 1 0-4 0M7 16a2 2 0 1 0 4 0 2 2 0 1 0-4 0",
  plus: "M12 5v14M5 12h14",
  close: "M6 6l12 12M18 6L6 18",
  back: "M15 5l-7 7 7 7",
  check: "M4 12.5l5 5L20 6.5",
  record: "M3 12h2M19 12h2M5 8v8M8 6v12M16 6v12M19 8v8M8 12h8",
  trophy: "M8 4h8v6a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 14v4M8.5 20h7M12 18v2",
  week: "M6 21V4M6 5h12l-3 4 3 4H6",
  photo: "M4 8h4l1.5-2h5L16 8h4v11H4zM9 13a3 3 0 1 0 6 0 3 3 0 1 0-6 0",
};
export const Icon = ({ name }: { name: keyof typeof paths }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]} /></svg>
);
