// Converte atividades do Strava e do Garmin para o mesmo formato.
// Sem dependências: roda no Deno (Edge Function) e no Node (testes).

export type Sport = "natacao" | "bike" | "corrida" | "forca" | "multi" | "outro";

export interface ActivityRow {
  source: "strava" | "garmin";
  external_id: string;
  name: string | null;
  sport: Sport;
  raw_type: string | null;
  start_time: string; // ISO UTC
  local_date: string; // YYYY-MM-DD no fuso do atleta
  duration_s: number;
  moving_s: number | null;
  distance_m: number | null;
  avg_hr: number | null;
  max_hr: number | null;
  elevation_m: number | null;
  calories: number | null;
  raw: unknown;
}

// deno-lint-ignore no-explicit-any
type Json = any;

export function classifySport(rawType: string | null | undefined): Sport {
  const t = (rawType ?? "").toLowerCase();
  if (!t) return "outro";
  if (t.includes("triathlon") || t.includes("multi_sport") || t.includes("multisport")) return "multi";
  if (t.includes("swim")) return "natacao";
  if (t.includes("run")) return "corrida";
  if (t.includes("ride") || t.includes("cycl") || t.includes("bik") || t.includes("velomobile") || t.includes("handcycle")) return "bike";
  // indoor_cardio é como o Garmin registra treinos de Hyrox/funcional
  if (t.includes("strength") || t.includes("weight") || t.includes("crossfit") || t.includes("hiit") || t === "indoor_cardio") return "forca";
  return "outro";
}

function int(v: unknown): number | null {
  const n = num(v);
  return n === null ? null : Math.round(n);
}

function num(v: unknown): number | null {
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}

// Strava: GET /api/v3/athlete/activities
export function fromStrava(a: Json): ActivityRow {
  const type = a.sport_type ?? a.type ?? null;
  return {
    source: "strava",
    external_id: String(a.id),
    name: a.name ?? null,
    sport: classifySport(type),
    raw_type: type,
    start_time: new Date(a.start_date).toISOString(),
    // start_date_local vem com "Z" mas já está no horário local do atleta
    local_date: String(a.start_date_local ?? a.start_date).slice(0, 10),
    duration_s: Math.round(num(a.elapsed_time) ?? num(a.moving_time) ?? 0),
    moving_s: int(a.moving_time),
    distance_m: num(a.distance),
    avg_hr: num(a.average_heartrate),
    max_hr: num(a.max_heartrate),
    elevation_m: num(a.total_elevation_gain),
    calories: num(a.calories) ?? (num(a.kilojoules) !== null ? Math.round(num(a.kilojoules)!) : null),
    raw: a,
  };
}

function garminUtc(a: Json): string {
  if (a.startTimeGMT) return new Date(String(a.startTimeGMT).replace(" ", "T") + "Z").toISOString();
  if (a.beginTimestamp) return new Date(Number(a.beginTimestamp)).toISOString();
  return new Date(String(a.startTimeLocal).replace(" ", "T") + "Z").toISOString();
}

// Garmin Personal API: GET /activitylist-service/activities/search/activities
export function fromGarmin(a: Json): ActivityRow {
  const type = a.activityType?.typeKey ?? a.activityTypeDTO?.typeKey ?? null;
  const startUtc = garminUtc(a);
  return {
    source: "garmin",
    external_id: String(a.activityId),
    name: a.activityName ?? null,
    sport: classifySport(type),
    raw_type: type,
    start_time: startUtc,
    local_date: a.startTimeLocal ? String(a.startTimeLocal).slice(0, 10) : startUtc.slice(0, 10),
    duration_s: Math.round(num(a.duration) ?? num(a.elapsedDuration) ?? num(a.movingDuration) ?? 0),
    moving_s: int(a.movingDuration),
    distance_m: num(a.distance),
    avg_hr: num(a.averageHR),
    max_hr: num(a.maxHR),
    elevation_m: num(a.elevationGain),
    calories: num(a.calories),
    raw: a,
  };
}

// A busca do Garmin pode devolver uma lista ou um objeto com a lista dentro.
export function garminList(body: Json): Json[] {
  if (Array.isArray(body)) return body;
  if (body && Array.isArray(body.activityList)) return body.activityList;
  if (body && Array.isArray(body.activities)) return body.activities;
  if (body && Array.isArray(body.data)) return body.data;
  return [];
}

export function jwtExp(token: string): number | null {
  try {
    const part = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const json = JSON.parse(atob(part + "=".repeat((4 - (part.length % 4)) % 4)));
    return typeof json.exp === "number" ? json.exp : null;
  } catch {
    return null;
  }
}
