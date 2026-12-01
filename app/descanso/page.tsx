import Ring from "@/components/Ring";
import SyncButton from "@/components/SyncButton";
import { IconHeart, IconMoon, IconBolt, IconSteps, IconBrain } from "@/components/icons";
import { ownerClient } from "@/lib/data";
import { daysBetween, fmtDate, todayISO, weekday } from "@/lib/plan";

export const dynamic = "force-dynamic";

interface Wellness {
  date: string;
  sleep_s: number | null;
  deep_s: number | null;
  light_s: number | null;
  rem_s: number | null;
  awake_s: number | null;
  sleep_start: string | null;
  sleep_end: string | null;
  resting_hr: number | null;
  avg_stress: number | null;
  max_stress: number | null;
  rest_stress_s: number | null;
  low_stress_s: number | null;
  medium_stress_s: number | null;
  high_stress_s: number | null;
  bb_high: number | null;
  bb_low: number | null;
  bb_charged: number | null;
  bb_drained: number | null;
  hrv_last_night: number | null;
  hrv_status: string | null;
  steps: number | null;
}

const SLEEP_GOAL_H = 8;

function hm(sec: number | null | undefined): string {
  if (!sec) return "—";
  const m = Math.round(sec / 60);
  const h = Math.floor(m / 60);
  return h ? `${h}h${String(m % 60).padStart(2, "0")}` : `${m} min`;
}

function clock(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
}

function avg(list: (number | null)[]): number | null {
  const v = list.filter((x): x is number => typeof x === "number" && x > 0);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

// Escala do Garmin: 0–25 descanso, 26–50 baixo, 51–75 médio, 76–100 alto
function stressLabel(v: number | null): string {
  if (v === null) return "—";
  if (v <= 25) return "Descansado";
  if (v <= 50) return "Baixo";
  if (v <= 75) return "Médio";
  return "Alto";
}

function readiness(last: Wellness | undefined, hrAvg: number | null): { title: string; text: string; tone: "ok" | "warn" } {
  if (!last) return { title: "Sem dados ainda", text: "Use o relógio para dormir e sincronize o Garmin Connect.", tone: "warn" };
  const flags: string[] = [];
  if (last.sleep_s !== null && last.sleep_s < 6 * 3600) flags.push("dormiu menos de 6 h");
  if (last.avg_stress !== null && last.avg_stress > 50) flags.push("estresse médio alto");
  if (last.resting_hr && hrAvg && last.resting_hr >= hrAvg + 5) flags.push("FC de repouso acima do normal");
  if (last.bb_high !== null && last.bb_high < 50) flags.push("Body Battery não passou de 50");
  if (flags.length === 0) return { title: "Pronto para treinar", text: "Sono, estresse e recuperação dentro do esperado. Siga o plano do dia.", tone: "ok" };
  if (flags.length === 1) return { title: "Atenção", text: `Você ${flags[0]}. Faça o treino, mas segure a intensidade se o corpo pedir.`, tone: "warn" };
  return { title: "Pegue leve hoje", text: `Sinais de cansaço: ${flags.join(", ")}. Troque intensidade por um treino leve em Z1–Z2 ou descanso.`, tone: "warn" };
}

export default async function Descanso() {
  const { sb } = await ownerClient();
  const { data, error } = await sb.from("wellness_days").select("*").order("date", { ascending: false }).limit(30);
  if (error) throw new Error(error.message);
  const days = (data ?? []) as Wellness[];
  const today = todayISO();

  const lastSleep = days.find((d) => d.sleep_s);
  const lastDay = days.find((d) => d.avg_stress !== null || d.resting_hr !== null);
  const week = days.slice(0, 7);
  const nights = days.filter((d) => d.sleep_s).slice(0, 7).reverse();
  const sleepAvg = avg(week.map((d) => d.sleep_s));
  const hrAvg = avg(days.slice(0, 14).map((d) => d.resting_hr));
  const stressAvg = avg(week.map((d) => d.avg_stress));
  const ready = readiness(days[0], hrAvg);
  const staleDays = days[0] ? daysBetween(days[0].date, today) : null;

  const stages = lastSleep
    ? [
        { k: "Profundo", v: lastSleep.deep_s ?? 0, c: "#2f7bff" },
        { k: "Leve", v: lastSleep.light_s ?? 0, c: "#66e0ff" },
        { k: "REM", v: lastSleep.rem_s ?? 0, c: "#c79bff" },
        { k: "Acordado", v: lastSleep.awake_s ?? 0, c: "#ff9a6b" },
      ]
    : [];
  const stagesTotal = stages.reduce((s, x) => s + x.v, 0) || 1;

  const stress = lastDay
    ? [
        { k: "Descanso", v: lastDay.rest_stress_s ?? 0, c: "#2f7bff" },
        { k: "Baixo", v: lastDay.low_stress_s ?? 0, c: "#ffd34d" },
        { k: "Médio", v: lastDay.medium_stress_s ?? 0, c: "#ff9a3c" },
        { k: "Alto", v: lastDay.high_stress_s ?? 0, c: "#ff5e3a" },
      ]
    : [];
  const stressTotal = stress.reduce((s, x) => s + x.v, 0) || 1;

  const maxNight = Math.max(SLEEP_GOAL_H * 3600 * 1.15, ...nights.map((n) => n.sleep_s ?? 0));

  return (
    <main className="shell">
      <header className="page-title">
        <h1>Descanso</h1>
        <SyncButton />
      </header>

      {staleDays !== null && staleDays > 2 && (
        <div className="msg err">Os últimos dados são de {fmtDate(days[0].date)}. Abra o app Garmin Connect no celular para o relógio sincronizar.</div>
      )}

      <section className="hero">
        <div>
          <h2>{lastSleep ? hm(lastSleep.sleep_s) : "—"}</h2>
          <p>{lastSleep ? `Noite de ${weekday(fmtShift(lastSleep.date, -1))} para ${weekday(lastSleep.date).toLowerCase()} · ${fmtDate(lastSleep.date)}` : "Sem registro de sono"}</p>
          {lastSleep && <p style={{ marginTop: 4 }}>Dormiu {clock(lastSleep.sleep_start)} · acordou {clock(lastSleep.sleep_end)}</p>}
          <span className="sub">Média 7 dias: {sleepAvg ? hm(sleepAvg) : "—"}</span>
        </div>
        <Ring value={lastSleep?.sleep_s ? Math.round((lastSleep.sleep_s / (SLEEP_GOAL_H * 3600)) * 100) : 0} />
      </section>

      <div className={`ready glass ${ready.tone}`}>
        <b>{ready.title}</b>
        <p>{ready.text}</p>
      </div>

      {lastSleep && (
        <>
          <div className="section-head"><h3>Fases do sono</h3><span>meta {SLEEP_GOAL_H} h</span></div>
          <div className="glass card">
            <div className="stack" role="img" aria-label={stages.map((s) => `${s.k} ${hm(s.v)}`).join(", ")}>
              {stages.filter((s) => s.v > 0).map((s) => (
                <i key={s.k} style={{ width: `${(s.v / stagesTotal) * 100}%`, background: s.c }} />
              ))}
            </div>
            <div className="stack-legend">
              {stages.map((s) => (
                <span key={s.k}><i style={{ background: s.c }} />{s.k} <b>{hm(s.v)}</b></span>
              ))}
            </div>
          </div>
        </>
      )}

      <div className="section-head"><h3>Últimas noites</h3><span>linha = meta de {SLEEP_GOAL_H} h</span></div>
      {nights.length === 0 ? (
        <div className="glass empty">Nenhuma noite registrada ainda.</div>
      ) : (
        <>
          <div className="bars sleep-bars" role="img" aria-label={nights.map((n) => `${weekday(n.date)} ${hm(n.sleep_s)}`).join("; ")}>
            {nights.map((n) => {
              const h = n.sleep_s ? (n.sleep_s / maxNight) * 100 : 0;
              const ok = (n.sleep_s ?? 0) >= 7 * 3600;
              return (
                <div key={n.date} className="bar-col">
                  <div className="bar-track">
                    <div className="bar-plan" style={{ height: "100%", opacity: 0.35 }} />
                    <i className="goal-mark" style={{ bottom: `${((SLEEP_GOAL_H * 3600) / maxNight) * 100}%` }} />
                    {n.sleep_s ? <div className={ok ? "bar-done" : "bar-done low"} style={{ height: `${Math.max(6, h)}%` }} /> : null}
                  </div>
                  <span className="bar-day">{hm(n.sleep_s)}<br />{weekday(n.date)}</span>
                </div>
              );
            })}
          </div>
          <div className="legend">
            <span><i style={{ background: "var(--lime)" }} />7 h ou mais</span>
            <span><i style={{ background: "#ff9a6b" }} />Menos de 7 h</span>
          </div>
        </>
      )}

      <div className="tiles">
        <div className="tile glass">
          <div className="ico"><IconHeart width={19} height={19} /></div>
          <div className="val">{lastDay?.resting_hr ?? "—"}<small>bpm</small></div>
          <div className="lbl">FC de repouso{hrAvg ? ` · média ${Math.round(hrAvg)}` : ""}</div>
        </div>
        <div className="tile glass">
          <div className="ico"><IconBrain width={19} height={19} /></div>
          <div className="val">{lastDay?.avg_stress ?? "—"}<small>{stressLabel(lastDay?.avg_stress ?? null)}</small></div>
          <div className="lbl">Estresse médio{stressAvg ? ` · 7 dias ${Math.round(stressAvg)}` : ""}</div>
        </div>
        <div className="tile glass">
          <div className="ico"><IconBolt width={19} height={19} /></div>
          <div className="val">{lastDay?.bb_high ?? "—"}<small>máx</small></div>
          <div className="lbl">Body Battery{lastDay?.bb_charged ? ` · +${lastDay.bb_charged} na noite` : ""}</div>
        </div>
        <div className="tile glass">
          <div className="ico"><IconSteps width={19} height={19} /></div>
          <div className="val">{lastDay?.steps ? lastDay.steps.toLocaleString("pt-BR") : "—"}</div>
          <div className="lbl">Passos</div>
        </div>
        {lastDay?.hrv_last_night ? (
          <div className="tile glass big">
            <div>
              <div className="val">{lastDay.hrv_last_night}<small>ms</small></div>
              <div className="lbl">VFC na última noite{lastDay.hrv_status ? ` · ${lastDay.hrv_status.toLowerCase()}` : ""}</div>
            </div>
            <IconMoon />
          </div>
        ) : null}
      </div>

      {lastDay && (
        <>
          <div className="section-head"><h3>Seu dia em estresse</h3><span>{fmtDate(lastDay.date)}</span></div>
          <div className="glass card">
            <div className="stack" role="img" aria-label={stress.map((s) => `${s.k} ${hm(s.v)}`).join(", ")}>
              {stress.filter((s) => s.v > 0).map((s) => (
                <i key={s.k} style={{ width: `${(s.v / stressTotal) * 100}%`, background: s.c }} />
              ))}
            </div>
            <div className="stack-legend">
              {stress.map((s) => (
                <span key={s.k}><i style={{ background: s.c }} />{s.k} <b>{hm(s.v)}</b></span>
              ))}
            </div>
          </div>
        </>
      )}

      <div className="section-head"><h3>Histórico</h3><span>14 dias</span></div>
      {days.length === 0 ? (
        <div className="glass empty">Sem dados ainda.</div>
      ) : (
        days.slice(0, 14).map((d) => (
          <div key={d.date} className="act glass">
            <div className="badge"><IconMoon width={20} height={20} /></div>
            <div className="info">
              <b>{weekday(d.date)} {fmtDate(d.date)} · {hm(d.sleep_s)} de sono</b>
              <span>
                {[d.resting_hr ? `FC ${d.resting_hr}` : null, d.avg_stress !== null ? `estresse ${d.avg_stress}` : null, d.bb_high !== null ? `BB ${d.bb_high}` : null]
                  .filter(Boolean)
                  .join(" · ") || "sem dados do dia"}
              </span>
            </div>
          </div>
        ))
      )}
    </main>
  );
}

function fmtShift(date: string, days: number): string {
  const d = new Date(date + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}
