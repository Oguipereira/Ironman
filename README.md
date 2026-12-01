# Rumo ao 70.3

App pessoal de treino para o IRONMAN 70.3 Rio (8/ago/2027). Mostra o plano dia a dia e compara com o que foi feito, puxando as atividades do **Garmin** e do **Strava** sozinho, de hora em hora.

## Como funciona

```
Garmin Personal API ──┐
                      ├─► Edge Function "api" (Supabase) ──► Postgres ──► App Next.js
Strava API (OAuth) ───┘        ▲
                               └── pg_cron chama /sync a cada hora (minuto 7)
```

- **Banco (Supabase, projeto `treino-ironman`, São Paulo):**
  - `plan_days` guarda os 245 dias do plano.
  - `activities` guarda as atividades importadas.
  - `day_logs` guarda as suas anotações do dia.
  - As views `workouts`, `daily_summary` e `weekly_summary` juntam tudo.
- **Sem duplicata:** o Garmin manda os treinos para o Strava, então a mesma atividade chega duas vezes. A view `workouts` fica com a do Garmin e só usa a do Strava quando não há uma do Garmin começando até 3 min antes ou depois.
- **Segredos:** a chave do Garmin e os tokens do Strava ficam no schema `private`, que a API pública não expõe. Só a Edge Function os lê.
- **Dono único:** a primeira conta que entra vira dona (`claim_ownership`). Todas as tabelas têm RLS liberando leitura só para o dono.

## Primeiro uso

1. **Publicar o app (Vercel):**
   - Em vercel.com/new, importe este repositório.
   - Adicione as variáveis de `.env.example`.
   - Faça o deploy.
2. **Criar sua conta:** abra o app, toque em *Criar conta* e confirme pelo link que chega no e-mail.
   - O link pode cair em `localhost`. Não tem problema: a conta já fica confirmada e você entra pelo app.
   - Para o link ir ao endereço certo, defina a **Site URL** em Supabase → Authentication → URL Configuration.
3. **Fechar cadastros:** depois do primeiro login, desligue *Allow new users to sign up* em Supabase → Authentication → Sign In / Providers.
4. **Conectar o Garmin:**
   - Gere uma chave nova em <https://connect.garmin.com/app/settings/personalApiToken>. Ela aparece uma vez só, então escolha validade de 1 ano.
   - Cole a chave em *Conexões*.
5. **Conectar o Strava:**
   - Em <https://www.strava.com/settings/api>, copie o **Client ID** e o **Client Secret**.
   - Coloque `bpsfeayoyhspxjrnatcc.supabase.co` em **Authorization Callback Domain**.
   - Em *Conexões*, salve os dois valores e toque em *Autorizar no Strava*.
6. Toque em sincronizar. A primeira busca traz os últimos 60 dias.

## Desenvolvimento

```bash
npm install
cp .env.example .env.local
npm run dev        # http://localhost:3000
npm test           # testes da conversão Strava/Garmin
npm run build
```

Edge Function: `supabase/functions/api`. Para publicar, use `supabase functions deploy api --no-verify-jwt`; ela faz a própria checagem de login.
Migrations: `supabase/migrations`, já aplicadas no projeto.

## Limites conhecidos

- A API pessoal do Garmin só lê dados. Ela não envia treinos para o relógio.
- A chave do Garmin expira, no máximo em 1 ano. O app mostra o erro em *Conexões* quando isso acontecer.
- O Strava permite 200 chamadas a cada 15 min. A sincronização de hora em hora usa poucas.
