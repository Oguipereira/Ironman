import type { SVGProps } from "react";

const base = (p: SVGProps<SVGSVGElement>) => ({
  width: 22,
  height: 22,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  ...p,
});

export const IconHome = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z" /></svg>
);
export const IconChart = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><rect x="4" y="11" width="3.5" height="9" rx="1.75" /><rect x="10.25" y="5" width="3.5" height="15" rx="1.75" /><rect x="16.5" y="8" width="3.5" height="12" rx="1.75" /></svg>
);
export const IconCalendar = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>
);
export const IconLink = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M10 14a4.5 4.5 0 0 0 6.4 0l2.8-2.8a4.5 4.5 0 0 0-6.4-6.4L11.5 6" /><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-2.8 2.8a4.5 4.5 0 0 0 6.4 6.4l1.3-1.2" /></svg>
);
export const IconSwim = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M2 17c1.5 1.2 3 1.2 4.5 0s3-1.2 4.5 0 3 1.2 4.5 0 3-1.2 4.5 0" /><path d="M2 21c1.5 1.2 3 1.2 4.5 0s3-1.2 4.5 0 3 1.2 4.5 0 3-1.2 4.5 0" /><circle cx="16.5" cy="6.5" r="2" /><path d="m6 13 4-5 3 3 3-1" /></svg>
);
export const IconBike = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><circle cx="5.5" cy="16.5" r="3.5" /><circle cx="18.5" cy="16.5" r="3.5" /><path d="M5.5 16.5 9 9h6l3.5 7.5M9 9l3 7.5h-6.5M14 5h2.5l1.5 4" /></svg>
);
export const IconRun = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><circle cx="14.5" cy="4.5" r="2" /><path d="m7 21 3-6 3 2.5V21M9 11.5l3-3.5 3.5 3 3 .5M12 8l-2 4.5 3 2.5M5 10l3.5-2" /></svg>
);
export const IconDumbbell = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11" /></svg>
);
export const IconTrophy = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20.5h7M10 17h4" /></svg>
);
export const IconRest = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" /></svg>
);
export const IconRefresh = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M20 11a8 8 0 0 0-14.5-4.5L4 8M4 4v4h4M4 13a8 8 0 0 0 14.5 4.5L20 16M20 20v-4h-4" /></svg>
);
export const IconCheck = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
);
export const IconChevron = ({ dir = "right", ...p }: SVGProps<SVGSVGElement> & { dir?: "left" | "right" }) => (
  <svg {...base(p)}><path d={dir === "right" ? "m9 5 7 7-7 7" : "m15 5-7 7 7 7"} /></svg>
);

export function SportIcon({ sport, ...p }: { sport: string | null } & SVGProps<SVGSVGElement>) {
  switch (sport) {
    case "natacao": return <IconSwim {...p} />;
    case "bike": return <IconBike {...p} />;
    case "corrida": return <IconRun {...p} />;
    case "forca": return <IconDumbbell {...p} />;
    case "prova":
    case "multi": return <IconTrophy {...p} />;
    default: return <IconRest {...p} />;
  }
}
export const IconMoon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" /><path d="M16 4.5v3M14.5 6h3" /></svg>
);
export const IconHeart = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z" /><path d="M7 12h2.5l1.5-2.5 2 4 1.5-1.5H17" /></svg>
);
export const IconBolt = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><rect x="3" y="7" width="16" height="10" rx="2.5" /><path d="M21 10.5v3M11.5 9 9 12.5h3.5L10 15" /></svg>
);
export const IconSteps = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M8 3c1.7 0 2.5 1.8 2.5 4S9.7 11 8 11s-2.5-1.8-2.5-4S6.3 3 8 3zM6 13.5h4l-.5 3a2 2 0 0 1-3 0zM16 8c1.7 0 2.5 1.8 2.5 4s-.8 4-2.5 4-2.5-1.8-2.5-4 .8-4 2.5-4zM14 18.5h4l-.5 2a2 2 0 0 1-3 0z" /></svg>
);
export const IconBrain = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M9 4.5a2.5 2.5 0 0 0-2.5 2.5A2.5 2.5 0 0 0 4.5 9.5c0 .9.5 1.7 1.2 2.2A2.8 2.8 0 0 0 7.5 16a2.5 2.5 0 0 0 4.5 1.5V6A2 2 0 0 0 9 4.5zM15 4.5A2.5 2.5 0 0 1 17.5 7a2.5 2.5 0 0 1 2 2.5c0 .9-.5 1.7-1.2 2.2a2.8 2.8 0 0 1-1.8 4.3A2.5 2.5 0 0 1 12 17.5V6a2 2 0 0 1 3-1.5z" /></svg>
);
