// Datas e formatação compartilhadas.
export const TZ = "America/Sao_Paulo";
export const PLAN_START = "2026-12-07";
export const RACE_DATE = "2027-08-08";

export type Sport = "natacao" | "bike" | "corrida" | "forca" | "multi" | "prova" | "outro";

export interface DaySummary {
  date: string;
  week: number;
  phase: string;
  week_type: string;
  morning: string;
  morning_sport: Sport | null;
  morning_min: number;
  evening: string;
  evening_sport: Sport | null;
  evening_min: number;
  planned_min: number;
  done_min: number;
  natacao_min: number;
  bike_min: number;
  corrida_min: number;
  forca_min: number;
  n_workouts: number;
  status: "feito" | "parcial" | "nao" | null;
  rpe: number | null;
  notes: string | null;
}

export interface Workout {
  id: number;
  source: "strava" | "garmin";
  name: string | null;
  sport: Sport;
  start_time: string;
  local_date: string;
  duration_s: number;
  distance_m: number | null;
  avg_hr: number | null;
}

export function todayISO(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
}

export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 86400000);
}

export function weekOf(date: string): number {
  const d = daysBetween(PLAN_START, date);
  return Math.min(35, Math.max(1, Math.floor(d / 7) + 1));
}

export function fmtMin(m: number): string {
  if (!m) return "0 min";
  const h = Math.floor(m / 60);
  const r = Math.round(m % 60);
  if (!h) return `${r} min`;
  return r ? `${h}h${String(r).padStart(2, "0")}` : `${h}h`;
}

const WD = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
export function weekday(date: string): string {
  return WD[new Date(date + "T12:00:00Z").getUTCDay()];
}
export function dayNum(date: string): string {
  return date.slice(8, 10);
}
export function fmtDate(date: string): string {
  return `${date.slice(8, 10)}/${date.slice(5, 7)}`;
}

export const SPORT_LABEL: Record<string, string> = {
  natacao: "Natação",
  bike: "Bike",
  corrida: "Corrida",
  forca: "Força",
  multi: "Multi",
  prova: "Prova",
  outro: "Outro",
};

export function greeting(): string {
  const h = Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "numeric", hour12: false }).format(new Date()));
  if (h < 12) return "Bom dia";
  if (h < 18) return "Boa tarde";
  return "Boa noite";
}

export function pct(done: number, planned: number): number {
  if (!planned) return 0;
  return Math.round((done / planned) * 100);
}
