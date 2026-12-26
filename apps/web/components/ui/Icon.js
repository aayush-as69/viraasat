// Original line pictograms. Always paired with words; aria-hidden by default.
const PATHS = {
  bank: 'M3 10h18M5 10v8M9 10v8M15 10v8M19 10v8M3 20h18M12 3l9 5H3z',
  deposit: 'M4 6h16v12H4zM4 10h16M8 14h3',
  insurance: 'M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z',
  pension: 'M4 8h16v11H4zM9 8V5h6v3M4 13h16',
  fund: 'M4 19V5M4 19h16M7 15l4-4 3 3 5-6',
  demat: 'M5 4h10l4 4v12H5zM15 4v4h4M8 12h8M8 16h5',
  search: 'M11 4a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM16 16l4 4',
  government: 'M12 3l9 4H3zM5 9v8M10 9v8M14 9v8M19 9v8M3 20h18',
  post: 'M3 7h18v11H3zM3 7l9 6 9-6',
  other: 'M12 4a8 8 0 1 1 0 16 8 8 0 0 1 0-16zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5V14M12 17h.01',
  document: 'M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6',
  check: 'M5 12l4 4 10-10',
  home: 'M3 11l9-7 9 7M6 10v10h12V10',
  claims: 'M5 4h14v16H5zM8 9h8M8 13h8M8 17h5',
  help: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5V14M12 17h.01',
  mic: 'M12 3a3 3 0 0 1 3 3v6a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5 11a7 7 0 0 0 14 0M12 18v3',
  speaker: 'M4 9h4l5-4v14l-5-4H4zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11',
  write: 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
  people: 'M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3 20c0-3 3-5 6-5s6 2 6 5M16 11a3 3 0 1 0 0-6M21 20c0-2.5-2-4.3-4.5-4.9',
  lock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3',
  letter: 'M4 6h16v12H4zM4 6l8 7 8-7',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  question: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18zM12 8v5M12 16h.01',
  print: 'M7 9V4h10v5M6 18H4v-7h16v7h-2M7 14h10v6H7z',
  compare: 'M7 4v16M17 4v16M3 8h8M13 16h8',
  sources: 'M5 4h11l3 3v13H5zM9 9h6M9 13h6M9 17h3',
  camera: 'M4 8h4l2-3h4l2 3h4v11H4zM12 17a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z',
  warning: 'M12 4l9 16H3zM12 10v4M12 17h.01',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  plus: 'M12 5v14M5 12h14',
};

export default function Icon({ name, size = 24, title, className }) {
  const d = PATHS[name] || PATHS.other;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"
      className={className} aria-hidden={title ? undefined : true} role={title ? 'img' : undefined}>
      {title ? <title>{title}</title> : null}
      <path d={d} />
    </svg>
  );
}

export const CATEGORY_ICON = {
  bank_savings: 'bank',
  deposit: 'deposit',
  life_insurance: 'insurance',
  epf_pension: 'pension',
  mutual_fund: 'fund',
  demat: 'demat',
  unclaimed_deposit: 'search',
  government_benefit: 'government',
  post_office: 'post',
  other: 'other',
};
