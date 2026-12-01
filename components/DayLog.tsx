"use client";
import { useState } from "react";
import { supabaseBrowser } from "@/lib/supabase-browser";

type Status = "feito" | "parcial" | "nao" | null;

export default function DayLog({ date, status, rpe, notes }: { date: string; status: Status; rpe: number | null; notes: string | null }) {
  const [s, setS] = useState<Status>(status);
  const [r, setR] = useState<string>(rpe ? String(rpe) : "");
  const [n, setN] = useState(notes ?? "");
  const [saved, setSaved] = useState<"" | "ok" | "err">("");

  async function save(next: { status?: Status; rpe?: string; notes?: string }) {
    const row = {
      date,
      status: next.status !== undefined ? next.status : s,
      rpe: (next.rpe ?? r) ? Number(next.rpe ?? r) : null,
      notes: (next.notes ?? n) || null,
      updated_at: new Date().toISOString(),
    };
    const { error } = await supabaseBrowser().from("day_logs").upsert(row);
    setSaved(error ? "err" : "ok");
    setTimeout(() => setSaved(""), 1500);
  }

  const opts: { v: Exclude<Status, null>; label: string }[] = [
    { v: "feito", label: "Feito" },
    { v: "parcial", label: "Parcial" },
    { v: "nao", label: "Não fiz" },
  ];

  return (
    <div className="log">
      <div className="seg" role="group" aria-label="Como foi o dia">
        {opts.map((o) => (
          <button
            key={o.v}
            type="button"
            className={s === o.v ? "on" : ""}
            aria-pressed={s === o.v}
            onClick={() => {
              const v = s === o.v ? null : o.v;
              setS(v);
              save({ status: v });
            }}
          >
            {o.label}
          </button>
        ))}
      </div>
      <select
        aria-label="Esforço de 1 a 10"
        value={r}
        onChange={(e) => {
          setR(e.target.value);
          save({ rpe: e.target.value });
        }}
      >
        <option value="">Esforço</option>
        {Array.from({ length: 10 }, (_, i) => i + 1).map((i) => (
          <option key={i} value={i}>{i}</option>
        ))}
      </select>
      <input
        aria-label="Observações"
        placeholder="Como se sentiu?"
        value={n}
        onChange={(e) => setN(e.target.value)}
        onBlur={() => n !== (notes ?? "") && save({ notes: n })}
      />
      {saved === "ok" && <span className="hint" style={{ color: "var(--lime)" }}>salvo</span>}
      {saved === "err" && <span className="hint" style={{ color: "var(--danger)" }}>erro ao salvar</span>}
    </div>
  );
}
