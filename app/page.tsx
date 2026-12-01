import Link from "next/link";
import Ring from "@/components/Ring";
import SyncButton from "@/components/SyncButton";
import WorkoutItem from "@/components/WorkoutItem";
import { IconBike, IconCheck, IconDumbbell, IconRun, IconSwim, SportIcon } from "@/components/icons";
import { getWeekDays, getWorkouts, ownerClient } from "@/lib/data";
import { PLAN_START, RACE_DATE, daysBetween, dayNum, fmtMin, greeting, pct, todayISO, weekOf, weekday } from "@/lib/plan";

export const dynamic = "force-dynamic";

export default async function Home() {
  const { sb, user } = await ownerClient();
  const today = todayISO();
  const week = weekOf(today);
  const days = await getWeekDays(sb, week);
  const recent = await getWorkouts(sb, "2000-01-01", "2100-01-01", 5);

  const planned = days.reduce((s, d) => s + d.planned_min, 0);
  const done = days.reduce((s, d) => s + d.done_min, 0);
  const sum = (k: "natacao_min" | "bike_min" | "corrida_min" | "forca_min") => days.reduce((s, d) => s + d[k], 0);
  const todayRow = days.find((d) => d.date === today);
  const startsIn = daysBetween(today, PLAN_START);
  const raceIn = daysBetween(today, RACE_DATE);
  const name = (user.email ?? "").split("@")[0];
  const preview = startsIn > 0 ? days[0] : todayRow;

  const sessions = preview
    ? [
        { when: "Manhã", text: preview.morning, sport: preview.morning_sport, min: preview.morning_min },
        { when: "Noite", text: preview.evening, sport: preview.evening_sport, min: preview.evening_min },
      ].filter((s) => s.when === "Manhã" || s.min > 0 || !["—", "Descanso"].includes(s.text))
    : [];
  const doneToday = (todayRow?.done_min ?? 0) > 0;

  return (
    <main className="shell">
      <header className="top">
        <div className="hello">
          <div className="avatar">{name.slice(0, 1).toUpperCase() || "G"}</div>
          <div>
            <h1>{greeting()}, {name || "atleta"}</h1>
            <p>{raceIn > 0 ? `${raceIn} dias para o 70.3 Rio` : raceIn === 0 ? "Hoje é dia de prova!" : "70.3 concluído"}</p>
          </div>
        </div>
        <SyncButton />
      </header>

      <nav className="pills" aria-label="Dias da semana">
        {days.map((d) => (
          <Link key={d.date} href={`/semana?w=${week}#d-${d.date}`} className={d.date === today ? "pill today" : "pill"}>
            {weekday(d.date).slice(0, 1)}
            <b>{dayNum(d.date)}</b>
            {d.done_min > 0 && <i className="dot" />}
          </Link>
        ))}
      </nav>

      <section className="hero">
        <div>
          <h2>Semana {week}</h2>
          <p>{days[0]?.phase}{days[0]?.week_type !== "Carga" ? ` · ${days[0]?.week_type}` : ""}</p>
          <p style={{ marginTop: 4 }}>{fmtMin(done)} de {fmtMin(planned)}</p>
          {startsIn > 0 && <span className="sub">Começa em {startsIn} {startsIn === 1 ? "dia" : "dias"}</span>}
        </div>
        <Ring value={pct(done, planned)} />
      </section>

      <div className="chips">
        <div className="chip"><span className="ico swim"><IconSwim width={18} height={18} /></span><div><span>Natação</span><b>{fmtMin(sum("natacao_min"))}</b></div></div>
        <div className="chip"><span className="ico bike"><IconBike width={18} height={18} /></span><div><span>Bike</span><b>{fmtMin(sum("bike_min"))}</b></div></div>
        <div className="chip"><span className="ico run"><IconRun width={18} height={18} /></span><div><span>Corrida</span><b>{fmtMin(sum("corrida_min"))}</b></div></div>
        <div className="chip"><span className="ico str"><IconDumbbell width={18} height={18} /></span><div><span>Força</span><b>{fmtMin(sum("forca_min"))}</b></div></div>
      </div>

      <div className="section-head">
        <h3>{startsIn > 0 ? "Primeiro dia do plano" : "Treino de hoje"}</h3>
        {todayRow && <span>{doneToday ? `${fmtMin(todayRow.done_min)} feitos` : fmtMin(todayRow.planned_min)}</span>}
      </div>
      {sessions.length === 0 && <div className="glass empty">Sem treino planejado para hoje.</div>}
      {sessions.map((s) => (
        <div key={s.when} className={doneToday && startsIn <= 0 ? "session glass done" : "session glass"}>
          <div className={s.sport ? "badge" : "badge rest"}>
            {doneToday && startsIn <= 0 ? <IconCheck /> : <SportIcon sport={s.sport} />}
          </div>
          <div className="body">
            <div className="when">{s.when}</div>
            <div className="what">{s.text}</div>
          </div>
          {s.min > 0 && <div className="min">{fmtMin(s.min)}</div>}
        </div>
      ))}

      <div className="section-head" style={{ marginTop: 22 }}>
        <h3>Últimos treinos</h3>
        <Link href="/semana">Ver semana</Link>
      </div>
      {recent.length === 0 ? (
        <div className="glass empty">
          Nenhum treino importado ainda. <Link href="/conexoes" style={{ color: "var(--lime)", fontWeight: 700 }}>Conecte o Garmin e o Strava</Link>.
        </div>
      ) : (
        recent.map((w) => <WorkoutItem key={w.id} w={w} />)
      )}
    </main>
  );
}
