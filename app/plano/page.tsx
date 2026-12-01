import Link from "next/link";
import { ownerClient } from "@/lib/data";
import { RACE_DATE, daysBetween, fmtDate, fmtMin, pct, todayISO, weekOf } from "@/lib/plan";

export const dynamic = "force-dynamic";

interface Week {
  week: number;
  start_date: string;
  end_date: string;
  phase: string;
  week_type: string;
  planned_min: number;
  done_min: number;
}

export default async function Plano() {
  const { sb } = await ownerClient();
  const { data, error } = await sb.from("weekly_summary").select("*").order("week");
  if (error) throw new Error(error.message);
  const weeks = (data ?? []) as Week[];
  const today = todayISO();
  const current = weekOf(today);
  const totalPlan = weeks.reduce((s, w) => s + w.planned_min, 0);
  const totalDone = weeks.reduce((s, w) => s + w.done_min, 0);

  const phases: { name: string; weeks: Week[] }[] = [];
  for (const w of weeks) {
    const last = phases[phases.length - 1];
    if (last && last.name === w.phase) last.weeks.push(w);
    else phases.push({ name: w.phase, weeks: [w] });
  }

  return (
    <main className="shell">
      <header className="page-title"><h1>Plano completo</h1></header>

      <div className="tiles">
        <div className="tile glass">
          <div className="val">{Math.max(0, daysBetween(today, RACE_DATE))}</div>
          <div className="lbl">dias até 8/ago</div>
        </div>
        <div className="tile glass">
          <div className="val">{Math.round(totalDone / 60)}<small>de {Math.round(totalPlan / 60)} h</small></div>
          <div className="lbl">horas no ciclo</div>
        </div>
      </div>

      {phases.map((p) => (
        <section key={p.name}>
          <div className="phase-title">{p.name}</div>
          {p.weeks.map((w) => (
            <Link key={w.week} href={`/semana?w=${w.week}`} className={w.week === current ? "wk glass current" : "wk glass"}>
              <div className="n">{w.week}</div>
              <div className="info">
                <b>{fmtDate(w.start_date)} a {fmtDate(w.end_date)}{w.week_type !== "Carga" ? ` · ${w.week_type}` : ""}</b>
                <div className="progress"><i style={{ width: `${Math.min(100, pct(w.done_min, w.planned_min))}%` }} /></div>
              </div>
              <div className="h">{fmtMin(w.done_min)}<br />de {fmtMin(w.planned_min)}</div>
            </Link>
          ))}
        </section>
      ))}
    </main>
  );
}
