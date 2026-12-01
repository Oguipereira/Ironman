import { SportIcon } from "./icons";
import { SPORT_LABEL, fmtDate, fmtMin, type Workout } from "@/lib/plan";

function distance(w: Workout) {
  if (!w.distance_m) return null;
  if (w.sport === "natacao") return `${Math.round(w.distance_m).toLocaleString("pt-BR")} m`;
  return `${(w.distance_m / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} km`;
}

export default function WorkoutItem({ w }: { w: Workout }) {
  const parts = [fmtDate(w.local_date), fmtMin(Math.round(w.duration_s / 60)), distance(w), w.avg_hr ? `${Math.round(w.avg_hr)} bpm` : null].filter(Boolean);
  return (
    <div className="act glass">
      <div className="badge">
        <SportIcon sport={w.sport} />
      </div>
      <div className="info">
        <b>{w.name || SPORT_LABEL[w.sport]}</b>
        <span>{parts.join(" · ")}</span>
      </div>
      <span className={`src ${w.source}`}>{w.source === "garmin" ? "GARMIN" : "STRAVA"}</span>
    </div>
  );
}
