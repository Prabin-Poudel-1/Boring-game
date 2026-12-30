const paths = {
  wrench: 'M21 5.5 17 9.5l-3-3 4-4a6 6 0 0 0-7.7 7.7l-7.5 7.5a2.5 2.5 0 0 0 3.5 3.5l7.5-7.5A6 6 0 0 0 21 5.5Z',
  passenger: 'M15 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM3 21v-2a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v2M19 7h4m-2-2v4',
  pause: 'M8 5v14 M16 5v14',
  play: 'm8 4 11 8-11 8z',
  sliders: 'M3 7h7m4 0h7M3 17h11m4 0h3M10 4v6m7 4v6',
  audio: 'm3 9 4 0 5-4v14l-5-4H3z M16 8q4 4 0 8m3-11q7 7 0 14',
  mute: 'm3 9 4 0 5-4v14l-5-4H3z M16 9l5 6m0-6-5 6',
  close: 'm6 6 12 12M18 6 6 18',
  pulse: 'M2 12h5l3-8 4 16 3-8h5',
  camera: 'M3 7h5l2-3h4l2 3h5v13H3z M15.5 13a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0',
  map: 'm3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z M9 3v15m6-12v15',
  peak: 'm2 19 7-11 3 4 4-8 7 15z M13 10l3 2 2-2',
  keyboard: 'M2 5h20v14H2z M5 9h1m3 0h1m3 0h1m3 0h1M5 12h1m3 0h1m3 0h1m3 0h1m-10 4h8',
  pin: 'M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0z M14 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  chevron: 'm8 10 4 4 4-4',
  gauge: 'M3 17a9 9 0 1 1 18 0 M12 14l4-5',
  layers: 'm2 8 10-5 10 5-10 5z M3 12l9 5 9-5m-18 4 9 5 9-5',
  drive: 'm3 14 2-6h14l2 6v5h-3v-2H6v2H3z M3 13h18m-15 2h2m8 0h2',
  reset: 'M4 5v6h6m-6 0a8 8 0 1 1 1 8',
  save: 'M4 3h13l3 3v15H4z M8 3v6h8V3 M8 21v-8h8v8',
}
export type IconName = keyof typeof paths
export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={name === 'pause' ? 3 : 1.6}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  )
}
