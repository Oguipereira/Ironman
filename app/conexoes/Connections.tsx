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

const STRAVA_MSG: Record<string, { type: "ok" | "err"; text: string }> = {
  ok: { type: "ok", text: "Strava conectado! Clique em Sincronizar para buscar os treinos." },
  negado: { type: "err", text: "Você cancelou a autorização no Strava." },
  sem_permissao: { type: "err", text: "Marque a permissão de ver atividades ao autorizar no Strava." },
  erro: { type: "err", text: "O Strava recusou o código. Confira o Client Secret e tente de novo." },
};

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

export default function Connections({ stravaResult, runs }: { stravaResult: string | null; runs: Run[] }) {
  const router = useRouter();
  const [st, setSt] = useState<Status | null>(null);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(stravaResult ? STRAVA_MSG[stravaResult] ?? null : null);
  const [busy, setBusy] = useState<string>("");
  const [clientId, setClientId] = useState("");
  const [secret, setSecret] = useState("");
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
    if (stravaResult) router.replace("/conexoes");
  }, [load, stravaResult, router]);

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

  const callback = st ? `https://${st.callback_domain}/functions/v1/api/strava/callback` : "";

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
              setTimeout(() => setMsg({ type: r.results.some((x) => x.error) ? "err" : "ok", text: parts.length ? parts.join(" · ") : "Conecte uma fonte primeiro." }), 0);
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
                <p>Fonte principal · sincronizado {when(st.garmin.last_sync_at)}</p>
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

          {/* ---------- Strava ---------- */}
          <section className="card glass">
            <div className="card-head">
              <div className="logo strava">S</div>
              <div>
                <h3>Strava</h3>
                <p>{st.strava.athlete ? `${st.strava.athlete} · ` : ""}sincronizado {when(st.strava.last_sync_at)}</p>
              </div>
              <span className={st.strava.connected ? "status on" : "status"}>{st.strava.connected ? "Ativo" : st.strava.app_configured ? "Falta autorizar" : "Desligado"}</span>
            </div>
            {st.strava.last_error && <div className="msg err">{st.strava.last_error}</div>}

            {!st.strava.app_configured && (
              <>
                <details className="steps" open>
                  <summary>Onde achar os dados do seu app</summary>
                  <ol>
                    <li>Abra <a href="https://www.strava.com/settings/api" target="_blank" rel="noreferrer" style={{ color: "var(--lime)" }}>strava.com/settings/api</a>. Lá aparecem o <b>Client ID</b> e o <b>Client Secret</b> (clique em mostrar).</li>
                    <li>Em <b>Authorization Callback Domain</b>, coloque <code>{st.callback_domain}</code> e salve.</li>
                    <li>Cole os dois valores aqui.</li>
                  </ol>
                </details>
                <div className="field">
                  <label htmlFor="cid">Client ID</label>
                  <input id="cid" inputMode="numeric" value={clientId} onChange={(e) => setClientId(e.target.value)} />
                </div>
                <div className="field">
                  <label htmlFor="csec">Client Secret</label>
                  <input id="csec" type="password" autoComplete="off" value={secret} onChange={(e) => setSecret(e.target.value)} />
                </div>
                <button className="btn" disabled={!clientId || !secret || !!busy} onClick={() => act("s-app", async () => { await call("strava/app", { client_id: clientId, client_secret: secret }); setSecret(""); })}>
                  Salvar dados do app
                </button>
              </>
            )}

            {st.strava.app_configured && !st.strava.connected && (
              <>
                <p className="hint">Confira que o <b>Authorization Callback Domain</b> do seu app no Strava está como <code>{st.callback_domain}</code>.</p>
                <div className="row" style={{ marginTop: 10 }}>
                  <button
                    className="btn"
                    disabled={!!busy}
                    onClick={() =>
                      act("s-auth", async () => {
                        const { url } = await call<{ url: string }>("strava/authorize", { return_to: `${window.location.origin}/conexoes` });
                        window.location.href = url;
                      })
                    }
                  >
                    Autorizar no Strava
                  </button>
                </div>
              </>
            )}

            {st.strava.connected && (
              <div className="row">
                <button className="btn ghost small" disabled={!!busy} onClick={() => act("s-off", () => call("strava/disconnect").then(() => undefined))}>Desconectar</button>
              </div>
            )}
            <p className="hint" style={{ marginTop: 12 }}>Treinos que o Garmin já mandou para o Strava não contam duas vezes: o app fica com a versão do Garmin.</p>
          </section>

          {/* ---------- histórico ---------- */}
          <div className="section-head"><h3>Últimas sincronizações</h3><span>a cada hora</span></div>
          {runs.length === 0 ? (
            <div className="glass empty">Nenhuma ainda.</div>
          ) : (
            runs.map((r) => (
              <div key={r.id} className="act glass">
                <div className="info">
                  <b>{r.provider === "garmin" ? "Garmin" : "Strava"} · {when(r.started_at)}</b>
                  <span>{r.status === "ok" ? `${r.inserted} novos · ${r.message ?? ""}` : r.message ?? r.status}</span>
                </div>
                <span className={r.status === "ok" ? "status on" : "status"}>{r.status === "ok" ? "ok" : r.status === "error" ? "erro" : "…"}</span>
              </div>
            ))
          )}
          <p className="hint" style={{ marginTop: 14 }}>Endereço de retorno do Strava: <code>{callback}</code></p>
        </>
      )}
    </main>
  );
}
