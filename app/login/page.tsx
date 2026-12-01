"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase-browser";
import { RACE_DATE, daysBetween, todayISO } from "@/lib/plan";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"entrar" | "criar">("entrar");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const days = daysBetween(todayISO(), RACE_DATE);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    const sb = supabaseBrowser();
    try {
      if (mode === "criar") {
        const { data, error } = await sb.auth.signUp({ email, password });
        if (error) throw error;
        if (!data.session) {
          setMsg({ type: "ok", text: "Conta criada. Confirme pelo link no seu e-mail e depois entre aqui." });
          setMode("entrar");
          return;
        }
      } else {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
      }
      const { data: owner, error: ownErr } = await sb.rpc("claim_ownership");
      if (ownErr) throw ownErr;
      if (!owner) {
        await sb.auth.signOut();
        throw new Error("Este app já tem dono. Entre com a conta do Gui.");
      }
      router.replace("/");
      router.refresh();
    } catch (err) {
      const text = err instanceof Error ? err.message : "Não deu certo.";
      setMsg({
        type: "err",
        text: text.includes("Invalid login") ? "E-mail ou senha incorretos." : text.includes("not confirmed") ? "Confirme o e-mail antes de entrar." : text,
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <div className="brand">Rumo ao 70.3</div>
      <h1>Transforme treino em linha de chegada</h1>
      <p className="lead">Seu plano dia a dia, com o que você fez no Garmin e no Strava aparecendo sozinho.</p>
      <div className="count">
        <div className="glass">
          <b>{Math.max(days, 0)}</b>
          <span>dias até o Rio</span>
        </div>
        <div className="glass">
          <b>113 km</b>
          <span>1,9 + 90 + 21,1</span>
        </div>
      </div>
      <form onSubmit={submit}>
        <div className="field">
          <label htmlFor="email">E-mail</label>
          <input id="email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="pw">Senha</label>
          <input
            id="pw"
            type="password"
            autoComplete={mode === "criar" ? "new-password" : "current-password"}
            minLength={8}
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        {msg && <div className={`msg ${msg.type}`}>{msg.text}</div>}
        <button className="btn" disabled={busy}>
          {busy ? "Aguarde…" : mode === "entrar" ? "Entrar" : "Criar conta"}
        </button>
      </form>
      <p className="switch">
        {mode === "entrar" ? "Primeira vez? " : "Já tem conta? "}
        <button type="button" onClick={() => setMode(mode === "entrar" ? "criar" : "entrar")}>
          {mode === "entrar" ? "Criar conta" : "Entrar"}
        </button>
      </p>
    </main>
  );
}
