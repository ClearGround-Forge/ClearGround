// 24px line icons for the sidebar
const Svg = ({ children, cap = true, join = true, className }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"
       strokeLinecap={cap ? "round" : undefined} strokeLinejoin={join ? "round" : undefined}
       className={className ?? "block size-[18px] flex-none"}>
    {children}
  </svg>
);

export const icons = {
  overview: <Svg cap={false} join={false}><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="13.5" width="7" height="7" rx="1.5" /></Svg>,
  map: <Svg cap={false}><path d="M9 4.5 3.5 6.5v13l5.5-2 6 2 5.5-2v-13l-5.5 2-6-2Z" /><path d="M9 4.5v13M15 6.5v13" /></Svg>,
  events: <Svg cap={false} join={false}><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="1" fill="currentColor" /></Svg>,
  reports: <Svg><path d="M6.5 3.5h7l4 4v13h-11z" /><path d="M13.5 3.5v4h4M9.5 12.5h5M9.5 16h5" /></Svg>,
  models: <Svg join={false}><rect x="6.5" y="6.5" width="11" height="11" rx="2" /><path d="M10 3.5v3M14 3.5v3M10 17.5v3M14 17.5v3M3.5 10h3M3.5 14h3M17.5 10h3M17.5 14h3" /></Svg>,
  settings: <Svg join={false}><path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><circle cx="16" cy="7" r="2" /><circle cx="8" cy="17" r="2" /></Svg>,
  menu: <Svg join={false} className="block size-4 flex-none"><path d="M4 7h16M4 12h16M4 17h10" /></Svg>,
};

export const layerIcons = {
  water: <path d="M3 7.5c1.5-1.4 3-1.4 4.5 0s3 1.4 4.5 0 3-1.4 4.5 0 3 1.4 4.5 0M3 12c1.5-1.4 3-1.4 4.5 0s3 1.4 4.5 0 3-1.4 4.5 0 3 1.4 4.5 0M3 16.5c1.5-1.4 3-1.4 4.5 0s3 1.4 4.5 0 3-1.4 4.5 0 3 1.4 4.5 0" />,
  homes: <><path d="M3.5 11 12 4l8.5 7" /><path d="M6 9.5v10h12v-10" /><path d="M10 19.5v-5h4v5" /></>,
  roads: <><path d="M8.5 3.5 4.5 20.5M15.5 3.5l4 17" /><path d="M12 4v2.5M12 10.5v3M12 17.5v3" /></>,
  crops: <><path d="M12 20.5V12" /><path d="M12 12C12 7.5 9 5 4.5 5c0 4.5 3 7 7.5 7ZM12 15c0-4 2.6-6.5 7-6.5 0 4-2.6 6.5-7 6.5Z" /><path d="M6 20.5h12" /></>,
  forest: <><path d="M12 3 6.5 10.5h3L5 17h14l-4.5-6.5h3Z" /><path d="M12 17v3.5" /></>,
};
