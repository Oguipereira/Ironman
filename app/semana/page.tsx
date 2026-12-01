import Link from "next/link";
import DayLog from "@/components/DayLog";
import SyncButton from "@/components/SyncButton";
import WorkoutItem from "@/components/WorkoutItem";
import { IconBike, IconChevron, IconDumbbell, IconRun, IconSwim, SportIcon } from "@/components/icons";
import { getWeekDays, getWorkouts, ownerClient } from "@/lib/data";
import { fmtDate, fmtMin, pct, todayISO, weekOf, weekday } from "@/lib/plan";

export const dynamic = "force-dynamic";

export default async function Semana({ searchParams }: { searchParams: Promise<{ w?: string }> }) {
  const { sb } = await ownerClient();
  const today = todayISO();
  const sp = await searchParams;
  const week = Math.min(35, Math.max(1, Number(sp.w) || weekOf(today)));
  const days = await getWeekDays(sb, week);
  if (days.length === 0) return <main className="shell"><div className="glass empty">Semana não encontrada.</div></main>;
  const workouts = await getWorkouts(sb, days[0].date, days[days.length - 1].date, 100);

  const planned = days.reduce((s, d) => s + d.planned_min, 0);
  const done = days.reduce((s, d) => s + d.done_min, 0);
  const max = Math.max(60, ...days.map((d) => Math.max(d.planned_min, d.done_min)));
  const sum = (k: "natacao_min" | "bike_min" | "corrida_min" | "forca_min") => days.reduce((s, d) => s + d[k], 0);
  const plannedBy = (sport: string) =>
    days.reduce((s, d) => s + (d.morning_sport === sport ? d.morning_min : 0) + (d.evening_sport === sport ? d.evening_min : 0), 0);

  const tiles = [
    { k: "natacao", label: "Natação", Icon: IconSwim, done: sum("natacao_min") },
    { k: "bike", label: "Bike", Icon: IconBike, done: sum("bike_min") },
    { k: "corrida", label: "Corrida", Icon: IconRun, done: sum("corrida_min") },
    { k: "forca", label: "Força", Icon: IconDumbbell, done: sum("forca_min") },
  ];

  return (
    <main className="shell">
      <header className="page-title">
        <h1>Minha semana</h1>
        <SyncButton />
      </header>

      <div className="week-nav">
        <Link className="icon-btn" href={`/semana?w=${Math.max(1, week - 1)}`} aria-label="Semana anterior"><IconChevron dir="left" /></Link>
        <div className="label">
          <b>Semana {week}</b>
          <span>{fmtDate(days[0].date)} a {fmtDate(days[days.length - 1].date)} · {days[0].phase}{days[0].week_type !== "Carga" ? ` · ${days[0].week_type}` : ""}</span>
        </div>
        <Link className="icon-btn" href={`/semana?w=${Math.min(35, week + 1)}`} aria-label="Próxima semana"><IconChevron /></Link>
      </div>

      <div className="bars" role="img" aria-label={`Planejado e feito por dia: ${days.map((d) => `${weekday(d.date)} ${fmtMin(d.done_min)} de ${fmtMin(d.planned_min)}`).join("; ")}`}>
        {days.map((d) => (
          <div key={d.date} className="bar-col">
            <div className="bar-track">
              <div className="bar-plan" style={{ height: `${Math.max(6, (d.planned_min / max) * 100)}%` }} />
              {d.done_min > 0 && <div className="bar-done" style={{ height: `${Math.max(6, (d.done_min / max) * 100)}%` }} />}
            </div>
            <span className={d.date === today ? "bar-day today" : "bar-day"}>{weekday(d.date)}</span>
          </div>
        ))}
      </div>
      <div className="legend">
        <span><i style={{ background: "rgba(255,255,255,.22)" }} />Planejado</span>
        <span><i style={{ background: "var(--lime)" }} />Feito</span>
      </div>

      <div className="tiles">
        <div className="tile glass big">
          <div>
            <div className="val">{fmtMin(done)}<small>de {fmtMin(planned)}</small></div>
            <div className="lbl">Total da semana</div>
          </div>
          <div className="val" style={{ color: "var(--lime)" }}>{pct(done, planned)}%</div>
        </div>
        {tiles.map(({ k, label, Icon, done: d }) => (
          <div key={k} className="tile glass">
            <div className="ico"><Icon width={19} height={19} /></div>
            <div className="val">{fmtMin(d)}</div>
            <div className="lbl">{label} · plano {fmtMin(plannedBy(k))}</div>
          </div>
        ))}
      </div>

      <div className="section-head"><h3>Dia a dia</h3></div>
      {days.map((d) => {
        const ratio = d.planned_min ? d.done_min / d.planned_min : 0;
        const past = d.date < today;
        const tag = d.done_min > 0
          ? { cls: ratio >= 0.8 ? "tag ok" : "tag low", text: `${fmtMin(d.done_min)} de ${fmtMin(d.planned_min)}` }
          : { cls: past && d.planned_min > 0 ? "tag low" : "tag", text: d.planned_min ? fmtMin(d.planned_min) : "Descanso" };
        return (
          <div key={d.date} id={`d-${d.date}`} className="day glass">
            <div className="day-head">
              <b>{weekday(d.date)} {fmtDate(d.date)}{d.date === today ? " · hoje" : ""}</b>
              <span className={tag.cls}>{tag.text}</span>
            </div>
            <div className="day-line"><SportIcon sport={d.morning_sport} width={17} height={17} />{d.morning}</div>
            {(d.evening_min > 0 || !["—", "Descanso"].includes(d.evening)) && <div className="day-line"><SportIcon sport={d.evening_sport} width={17} height={17} />{d.evening}</div>}
            {d.date <= today && <DayLog date={d.date} status={d.status} rpe={d.rpe} notes={d.notes} />}
          </div>
        );
      })}

      <div className="section-head" style={{ marginTop: 22 }}><h3>Treinos importados</h3><span>{workouts.length}</span></div>
      {workouts.length === 0 ? <div className="glass empty">Nada importado nesta semana.</div> : workouts.map((w) => <WorkoutItem key={w.id} w={w} />)}
    </main>
  );
}
