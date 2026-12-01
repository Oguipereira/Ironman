// Edge Function "api": integra Strava e Garmin e sincroniza as atividades.
//
// Rotas (todas sob /functions/v1/api):
//   POST /status            painel de integrações                  (dono)
//   POST /strava/app        salva Client ID e Client Secret         (dono)
//   POST /strava/authorize  devolve a URL de autorização do Strava  (dono)
//   GET  /strava/callback   retorno do OAuth do Strava              (público, protegido por state)
//   POST /strava/disconnect remove os tokens do Strava              (dono)
//   POST /garmin/key        valida e salva a chave pessoal Garmin   (dono)
//   POST /garmin/disconnect remove a chave do Garmin                (dono)
//   POST /sync              busca atividades novas                  (dono ou cron com x-cron-secret)
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import postgres from "npm:postgres@3.4.5";
import { fromGarmin, fromStrava, garminList, jwtExp, type ActivityRow } from "./normalize.ts";

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { prepare: false, max: 3 });

const STRAVA = "https://www.strava.com";
const GARMIN = "https://personal.connectapi.garmin.com";
const GARMIN_TOKEN_PATH = "/personalapitoken-service/personal-api/personal-api-key/token";
const CALLBACK_URL = `${SB_URL}/functions/v1/api/strava/callback`;
const FIRST_SYNC_DAYS = 60;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-cron-secret",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

// ---------- autenticação ----------
async function requireOwner(req: Request): Promise<string> {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  if (!token) throw new HttpError(401, "Faça login.");
  const sb = createClient(SB_URL, ANON);
  const { data, error } = await sb.auth.getUser(token);
  if (error || !data.user) throw new HttpError(401, "Sessão inválida. Entre de novo.");
  const [row] = await sql`select 1 from private.owner where user_id = ${data.user.id}`;
  if (!row) throw new HttpError(403, "Este usuário não é o dono do app.");
  return data.user.id;
}

async function isCron(req: Request): Promise<boolean> {
  const given = req.headers.get("x-cron-secret");
  if (!given) return false;
  const [row] = await sql`select value from private.config where key = 'cron_secret'`;
  return !!row && row.value === given;
}

// ---------- integrações ----------
type Integration = {
  provider: string;
  client_id: string | null;
  client_secret: string | null;
  access_token: string | null;
  refresh_token: string | null;
  expires_at: Date | null;
  api_key: string | null;
  athlete_name: string | null;
  last_sync_at: Date | null;
  last_error: string | null;
};

async function getIntegration(provider: "strava" | "garmin"): Promise<Integration | null> {
  const [row] = await sql<Integration[]>`select * from private.integrations where provider = ${provider}`;
  return row ?? null;
}

async function saveIntegration(provider: string, fields: Record<string, unknown>) {
  const row = { provider, ...fields, updated_at: new Date() };
  const cols = Object.keys(row);
  const updates = cols.filter((c) => c !== "provider");
  await sql`
    insert into private.integrations ${sql(row, cols)}
    on conflict (provider) do update set ${sql(row, updates)}`;
}

// ---------- Strava ----------
async function stravaToken(i: Integration): Promise<string> {
  if (!i.refresh_token || !i.client_id || !i.client_secret) throw new Error("Strava não conectado.");
  if (i.access_token && i.expires_at && i.expires_at.getTime() > Date.now() + 5 * 60_000) return i.access_token;
  const res = await fetch(`${STRAVA}/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: i.client_id,
      client_secret: i.client_secret,
      grant_type: "refresh_token",
      refresh_token: i.refresh_token,
    }),
  });
  if (!res.ok) throw new Error(`Strava recusou a renovação do token (${res.status}). Conecte de novo.`);
  const t = await res.json();
  await saveIntegration("strava", {
    access_token: t.access_token,
    refresh_token: t.refresh_token,
    expires_at: new Date(t.expires_at * 1000),
  });
  return t.access_token;
}

async function fetchStrava(i: Integration, since: Date): Promise<ActivityRow[]> {
  const token = await stravaToken(i);
  const after = Math.floor(since.getTime() / 1000);
  const rows: ActivityRow[] = [];
  for (let page = 1; page <= 10; page++) {
    const res = await fetch(`${STRAVA}/api/v3/athlete/activities?after=${after}&per_page=100&page=${page}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.status === 429) throw new Error("Limite de chamadas do Strava atingido; tenta de novo em 15 min.");
    if (!res.ok) throw new Error(`Strava respondeu ${res.status} ao listar atividades.`);
    const list = await res.json();
    if (!Array.isArray(list) || list.length === 0) break;
    rows.push(...list.map(fromStrava));
    if (list.length < 100) break;
  }
  return rows;
}

// ---------- Garmin ----------
async function garminToken(i: Integration, force = false): Promise<string> {
  if (!i.api_key) throw new Error("Garmin não conectado.");
  if (!force && i.access_token && i.expires_at && i.expires_at.getTime() > Date.now() + 60 * 60_000) {
    return i.access_token;
  }
  const res = await fetch(`${GARMIN}${GARMIN_TOKEN_PATH}`, {
    method: "POST",
    headers: { Authorization: `ApiKey ${i.api_key}` },
  });
  if (res.status === 401 || res.status === 403) throw new Error("Chave do Garmin inválida ou expirada. Gere uma nova.");
  if (!res.ok) throw new Error(`Garmin respondeu ${res.status} ao gerar o token.`);
  const token = (await res.text()).trim();
  const exp = jwtExp(token);
  const expires = new Date(exp ? exp * 1000 : Date.now() + 23 * 3600_000);
  await saveIntegration("garmin", { access_token: token, expires_at: expires });
  i.access_token = token;
  i.expires_at = expires;
  return token;
}

const isoDate = (d: Date) => d.toISOString().slice(0, 10);

async function fetchGarmin(i: Integration, since: Date): Promise<ActivityRow[]> {
  let token = await garminToken(i);
  const rows: ActivityRow[] = [];
  const end = new Date(Date.now() + 24 * 3600_000);
  for (let start = 0; start < 1000; start += 100) {
    const qs = new URLSearchParams({
      start: String(start),
      limit: "100",
      startDate: isoDate(since),
      endDate: isoDate(end),
    });
    const url = `${GARMIN}/activitylist-service/activities/search/activities?${qs}`;
    let res = await fetch(url, { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } });
    if (res.status === 401) {
      token = await garminToken(i, true);
      res = await fetch(url, { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } });
    }
    if (!res.ok) throw new Error(`Garmin respondeu ${res.status} ao listar atividades.`);
    const list = garminList(await res.json());
    rows.push(...list.filter((a) => a && a.activityId != null).map(fromGarmin));
    if (list.length < 100) break;
  }
  return rows;
}

// ---------- descanso (sono, estresse, body battery, HRV) ----------
// Guarda a resposta bruta de cada endpoint por janela de 7 dias; a função SQL
// private.refresh_wellness() interpreta e preenche public.wellness_days.
const WELLNESS: { kind: string; path: (s: string, e: string) => string }[] = [
  { kind: "sleep", path: (s, e) => `/sleep-service/sleep/dailySleepSummariesByDate?startDate=${s}&endDate=${e}` },
  { kind: "stress", path: (s, e) => `/usersummary-service/stats/stress/daily/${s}/${e}` },
  { kind: "body_battery", path: (s, e) => `/wellness-service/wellness/bodyBattery/reports/daily?startDate=${s}&endDate=${e}` },
  { kind: "hrv", path: (s, e) => `/hrv-service/hrv/daily/${s}/${e}` },
  { kind: "daily", path: (s, e) => `/usersummary-service/v2/dailysummaries?startDate=${s}&endDate=${e}` },
];

async function syncWellness(i: Integration, since: Date): Promise<number> {
  let token = await garminToken(i);
  let saved = 0;
  const today = new Date(Date.now() - 3 * 3600_000); // dia corrente em Brasília
  for (let start = new Date(since); start <= today; start = new Date(start.getTime() + 7 * 86400_000)) {
    const end = new Date(Math.min(start.getTime() + 6 * 86400_000, today.getTime()));
    const s = isoDate(start);
    const e = isoDate(end);
    for (const w of WELLNESS) {
      let body: unknown;
      try {
        let res = await fetch(`${GARMIN}${w.path(s, e)}`, { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } });
        if (res.status === 401) {
          token = await garminToken(i, true);
          res = await fetch(`${GARMIN}${w.path(s, e)}`, { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" } });
        }
        body = res.ok ? await res.json() : { error: res.status, text: (await res.text()).slice(0, 300) };
      } catch (err) {
        body = { error: String(err) };
      }
      await sql`insert into private.garmin_raw(kind, start_date, end_date, body)
                values (${w.kind}, ${s}, ${e}, ${sql.json(body as never)})
                on conflict (kind, start_date, end_date) do update set body = excluded.body, fetched_at = now()`;
      saved++;
    }
  }
  await sql`select private.refresh_wellness()`;
  return saved;
}

// ---------- sincronização ----------
async function upsert(rows: ActivityRow[]): Promise<number> {
  if (rows.length === 0) return 0;
  const cols = [
    "source", "external_id", "name", "sport", "raw_type", "start_time", "local_date", "duration_s",
    "moving_s", "distance_m", "avg_hr", "max_hr", "elevation_m", "calories", "raw",
  ] as const;
  const data = rows.map((r) => ({ ...r, raw: sql.json(r.raw as never) }));
  const res = await sql`
    insert into public.activities ${sql(data as never, cols as never)}
    on conflict (source, external_id) do update set
      name = excluded.name, sport = excluded.sport, raw_type = excluded.raw_type,
      start_time = excluded.start_time, local_date = excluded.local_date,
      duration_s = excluded.duration_s, moving_s = excluded.moving_s, distance_m = excluded.distance_m,
      avg_hr = excluded.avg_hr, max_hr = excluded.max_hr, elevation_m = excluded.elevation_m,
      calories = excluded.calories, raw = excluded.raw
    returning (xmax = 0) as inserted`;
  return res.filter((r) => r.inserted).length;
}

async function syncProvider(provider: "strava" | "garmin", days?: number) {
  const i = await getIntegration(provider);
  const ready = provider === "strava" ? !!i?.refresh_token : !!i?.api_key;
  if (!i || !ready) return { provider, skipped: true };

  const since = days
    ? new Date(Date.now() - days * 86400_000)
    : i.last_sync_at
    ? new Date(i.last_sync_at.getTime() - 2 * 86400_000) // margem para atividades enviadas com atraso
    : new Date(Date.now() - FIRST_SYNC_DAYS * 86400_000);

  const [run] = await sql`insert into public.sync_runs(provider) values (${provider}) returning id`;
  try {
    const rows = provider === "strava" ? await fetchStrava(i, since) : await fetchGarmin(i, since);
    const inserted = await upsert(rows);
    let wellness = "";
    if (provider === "garmin") {
      try {
        const n = await syncWellness(i, since);
        wellness = ` · descanso: ${n} consultas`;
      } catch (e) {
        wellness = ` · descanso falhou: ${e instanceof Error ? e.message : e}`;
      }
    }
    await saveIntegration(provider, { last_sync_at: new Date(), last_error: null });
    await sql`update public.sync_runs set finished_at = now(), status = 'ok', inserted = ${inserted},
              message = ${`${rows.length} atividades lidas${wellness}`} where id = ${run.id}`;
    return { provider, read: rows.length, inserted, wellness };
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    await saveIntegration(provider, { last_error: msg });
    await sql`update public.sync_runs set finished_at = now(), status = 'error', message = ${msg} where id = ${run.id}`;
    return { provider, error: msg };
  }
}

// ---------- rotas ----------
async function route(req: Request): Promise<Response> {
  const url = new URL(req.url);
  const idx = url.pathname.indexOf("/api");
  const path = (idx >= 0 ? url.pathname.slice(idx + 4) : url.pathname) || "/";
  const body = req.method === "POST" ? await req.json().catch(() => ({})) : {};

  if (path === "/strava/callback" && req.method === "GET") return stravaCallback(url);

  if (path === "/sync") {
    if (!(await isCron(req))) await requireOwner(req);
    const days = Number(body.days) > 0 ? Math.min(Number(body.days), 365) : undefined;
    const results = [await syncProvider("garmin", days), await syncProvider("strava", days)];
    return json({ ok: true, results });
  }

  await requireOwner(req);

  switch (path) {
    case "/status": {
      const s = await getIntegration("strava");
      const g = await getIntegration("garmin");
      return json({
        callback_domain: new URL(SB_URL).host,
        strava: {
          app_configured: !!(s?.client_id && s?.client_secret),
          client_id: s?.client_id ?? null,
          connected: !!s?.refresh_token,
          athlete: s?.athlete_name ?? null,
          last_sync_at: s?.last_sync_at ?? null,
          last_error: s?.last_error ?? null,
        },
        garmin: {
          connected: !!g?.api_key,
          key_hint: g?.api_key ? `…${g.api_key.slice(-4)}` : null,
          last_sync_at: g?.last_sync_at ?? null,
          last_error: g?.last_error ?? null,
        },
      });
    }
    case "/strava/app": {
      const client_id = String(body.client_id ?? "").trim();
      const client_secret = String(body.client_secret ?? "").trim();
      if (!/^\d+$/.test(client_id)) throw new HttpError(400, "O Client ID do Strava é só número.");
      if (client_secret.length < 20) throw new HttpError(400, "O Client Secret parece incompleto.");
      await saveIntegration("strava", { client_id, client_secret });
      return json({ ok: true });
    }
    case "/strava/authorize": {
      const s = await getIntegration("strava");
      if (!s?.client_id) throw new HttpError(400, "Salve primeiro o Client ID e o Client Secret.");
      const returnTo = String(body.return_to ?? "");
      if (!/^https?:\/\//.test(returnTo)) throw new HttpError(400, "return_to inválido.");
      const state = crypto.randomUUID();
      await sql`delete from private.oauth_states where created_at < now() - interval '1 hour'`;
      await sql`insert into private.oauth_states(state, return_to) values (${state}, ${returnTo})`;
      const qs = new URLSearchParams({
        client_id: s.client_id,
        redirect_uri: CALLBACK_URL,
        response_type: "code",
        approval_prompt: "auto",
        scope: "read,activity:read_all",
        state,
      });
      return json({ url: `${STRAVA}/oauth/authorize?${qs}` });
    }
    case "/strava/disconnect": {
      await saveIntegration("strava", { access_token: null, refresh_token: null, expires_at: null, athlete_name: null });
      return json({ ok: true });
    }
    case "/garmin/key": {
      const api_key = String(body.api_key ?? "").trim();
      if (api_key.length < 16) throw new HttpError(400, "A chave do Garmin parece incompleta.");
      const probe = { api_key, access_token: null, expires_at: null } as unknown as Integration;
      await saveIntegration("garmin", { api_key, access_token: null, expires_at: null, last_error: null });
      try {
        await garminToken(probe, true);
      } catch (e) {
        await saveIntegration("garmin", { api_key: null });
        throw new HttpError(400, e instanceof Error ? e.message : "Não consegui validar a chave.");
      }
      return json({ ok: true });
    }
    case "/garmin/disconnect": {
      await saveIntegration("garmin", { api_key: null, access_token: null, expires_at: null });
      return json({ ok: true });
    }
  }
  throw new HttpError(404, "Rota não encontrada.");
}

async function stravaCallback(url: URL): Promise<Response> {
  const state = url.searchParams.get("state") ?? "";
  const [st] = await sql`delete from private.oauth_states where state = ${state}
                         and created_at > now() - interval '30 minutes' returning return_to`;
  if (!st) return new Response("Link de autorização expirado. Volte ao app e tente de novo.", { status: 400 });
  const back = (q: string) => Response.redirect(`${st.return_to}${st.return_to.includes("?") ? "&" : "?"}${q}`, 302);

  if (url.searchParams.get("error")) return back("strava=negado");
  const scope = url.searchParams.get("scope") ?? "";
  if (!scope.includes("activity:read")) return back("strava=sem_permissao");

  const s = await getIntegration("strava");
  if (!s?.client_id || !s.client_secret) return back("strava=erro");
  const res = await fetch(`${STRAVA}/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: s.client_id,
      client_secret: s.client_secret,
      code: url.searchParams.get("code") ?? "",
      grant_type: "authorization_code",
    }),
  });
  if (!res.ok) return back("strava=erro");
  const t = await res.json();
  const name = [t.athlete?.firstname, t.athlete?.lastname].filter(Boolean).join(" ") || null;
  await saveIntegration("strava", {
    access_token: t.access_token,
    refresh_token: t.refresh_token,
    expires_at: new Date(t.expires_at * 1000),
    athlete_name: name,
    last_error: null,
  });
  return back("strava=ok");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  try {
    return await route(req);
  } catch (e) {
    if (e instanceof HttpError) return json({ error: e.message }, e.status);
    console.error(e);
    return json({ error: "Erro interno. Veja os logs da função." }, 500);
  }
});
