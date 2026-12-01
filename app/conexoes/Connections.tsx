"use client";
import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase-browser";
import { IconRefresh } from "@/components/icons";

interface Status {
  callback_domain: string;
  strava: { app_configured: boolean; client_id: string | null; connected: boolean; athlete: string | null; last_sync_at: string | null; last_error: string | null };
  garmin: { connected: boolean; key_hint: string | null; last_sync_at: string | null; last_error: string | null };
}

interface Run {
  id: number;
  provider: string;
  started_at: string;
  status: string;
  inserted: number;
  message: string | null;
}

function when(iso: string | null) {
  if (!iso) return "nunca";
  return new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

async function call<T = unknown>(path: string, body: object = {}): Promise<T> {
  const { data, error } = await supabaseBrowser().functions.invoke(`api/${path}`, { body });
  if (error) {
    let text = error.message;
    try {
      const ctx = (error as { context?: Response }).context;
      if (ctx) text = (await ctx.json()).error ?? text;
    } catch {}
    throw new Error(text);
  }
  return data as T;
}

export default function Connections({ runs }: { runs: Run[] }) {
  const router = useRouter();
  const [st, setSt] = useState<Status | null>(null);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = useState<string>("");
  const [gKey, setGKey] = useState("");

  const load = useCallback(async () => {
    try {
      setSt(await call<Status>("status"));
    } catch (e) {
      setMsg({ type: "err", text: e instanceof Error ? e.message : "Erro ao carregar." });
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function act(key: string, fn: () => Promise<void>) {
    setBusy(key);
    setMsg(null);
    try {
      await fn();
      await load();
    } catch (e) {
      setMsg({ type: "err", text: e instanceof Error ? e.message : "Não deu certo." });
    } finally {
      setBusy("");
    }
  }

  return (
    <main className="shell">
      <header className="page-title">
        <h1>Conexões</h1>
        <button
          className={busy === "sync" ? "icon-btn spinning" : "icon-btn"}
          aria-label="Sincronizar agora"
          disabled={!!busy}
          onClick={() =>
            act("sync", async () => {
              const r = await call<{ results: { provider: string; read?: number; inserted?: number; error?: string; skipped?: boolean }[] }>("sync");
              const parts = r.results.filter((x) => !x.skipped).map((x) => (x.error ? `${x.provider}: ${x.error}` : `${x.provider}: ${x.inserted} novos de ${x.read}`));
              setTimeout(() => setMsg({ type: r.results.some((x) => x.error) ? "err" : "ok", text: parts.length ? parts.join(" · ") : "Conecte o Garmin primeiro." }), 0);
              router.refresh();
            })
          }
        >
          <IconRefresh width={20} height={20} />
        </button>
      </header>

      {msg && <div className={`msg ${msg.type}`}>{msg.text}</div>}
      {!st && !msg && <div className="glass empty">Carregando…</div>}

      {st && (
        <>
          {/* ---------- Garmin ---------- */}
          <section className="card glass">
            <div className="card-head">
              <div className="logo garmin">G</div>
              <div>
                <h3>Garmin Connect</h3>
                <p>Seus treinos · sincronizado {when(st.garmin.last_sync_at)}</p>
              </div>
              <span className={st.garmin.connected ? "status on" : "status"}>{st.garmin.connected ? `Ativo ${st.garmin.key_hint}` : "Desligado"}</span>
            </div>
            {st.garmin.last_error && <div className="msg err">{st.garmin.last_error}</div>}
            {!st.garmin.connected ? (
              <>
                <details className="steps" open>
                  <summary>Como pegar a chave</summary>
                  <ol>
                    <li>Abra <a href="https://connect.garmin.com/app/settings/personalApiToken" target="_blank" rel="noreferrer" style={{ color: "var(--lime)" }}>Garmin Connect → Configurações → Personal API</a>.</li>
                    <li>Gere uma chave nova (a antiga aparece só uma vez, então não dá para recuperar). Escolha validade de 1 ano.</li>
                    <li>Copie e cole aqui embaixo.</li>
                  </ol>
                </details>
                <div className="field">
                  <label htmlFor="gkey">Chave pessoal da API</label>
                  <input id="gkey" type="password" autoComplete="off" value={gKey} onChange={(e) => setGKey(e.target.value)} />
                </div>
                <button className="btn" disabled={!gKey || !!busy} onClick={() => act("garmin", async () => { await call("garmin/key", { api_key: gKey }); setGKey(""); setMsg({ type: "ok", text: "Garmin conectado! Clique em Sincronizar." }); })}>
                  {busy === "garmin" ? "Validando…" : "Conectar Garmin"}
                </button>
              </>
            ) : (
              <div className="row">
                <button className="btn ghost small" disabled={!!busy} onClick={() => act("g-off", () => call("garmin/disconnect").then(() => undefined))}>Desconectar</button>
              </div>
            )}
          </section>

          {/* ---------- histórico ---------- */}
          <div className="section-head"><h3>Últimas sincronizações</h3><span>a cada hora</span></div>
          {runs.length === 0 ? (
            <div className="glass empty">Nenhuma ainda.</div>
          ) : (
            runs.map((r) => (
              <div key={r.id} className="act glass">
                <div className="info">
                  <b>Garmin · {when(r.started_at)}</b>
                  <span>{r.status === "ok" ? `${r.inserted} novos · ${r.message ?? ""}` : r.message ?? r.status}</span>
                </div>
                <span className={r.status === "ok" ? "status on" : "status"}>{r.status === "ok" ? "ok" : r.status === "error" ? "erro" : "…"}</span>
              </div>
            ))
          )}
        </>
      )}
    </main>
  );
}
