<div align="center">
  <img src="apps/web/public/icon.svg" alt="NFL Friends Sweepstakes Logo" width="96" />
  <h1>NFL Friends Sweepstakes</h1>
  <p>Bolão dos Playoffs e da Temporada da NFL entre amigos — responsivo para desktop e celular (PWA), com sincronização automática pela ESPN e hospedado em domínio único no Cloudflare Workers + D1 (Free Tier).</p>
</div>

---

## Funcionalidades

### 🏈 Ligas Flexíveis & Sincronização ESPN
- **Escopo configurável ao criar o bolão**: **Apenas Playoffs** (`PLAYOFFS`), **Temporada Regular** (`REGULAR_SEASON`) ou **Temporada Completa** (`FULL_SEASON`).
- **Sincronização automática**: busca confrontos, horários de kickoff e placares finais diretamente na API pública da ESPN, ignorando Pro Bowl e mapeando corretamente do Wild Card ao Super Bowl.
- **Otimizado para Cloudflare Free Tier**: cron diário (`0 9 * * *`), auto-sync sob demanda a cada 6 horas, skip de escritas idempotentes no D1 e botão manual para o comissário atualizar na hora que quiser.

### 🏆 Motor de Pontuação (`calculateGamePoints`)
1. **Critério A — Acerto do Vencedor (Base):** `+3 pontos` (`points_winner`), independente dos bônus de placar.
2. **Critério B — Bônus de Placar (Exclusão mútua — aplica apenas o maior tier atingido):**
   - **Tier 1 (`EXACT_SCORE`):** Placar exato dos dois times (`+4 pontos` → máximo de 7 pontos no jogo).
   - **Tier 2 (`ONE_TEAM_EXACT`):** Placar exato de apenas 1 time (`+2 pontos`), mesmo se errou o vencedor.
   - **Tier 3 (Fallback):** Avaliado somente se não atingiu Tier 1 nem Tier 2, com dois modos configuráveis:
     - `FIXED_MARGIN` (padrão): diferença absoluta de até `±2 pontos` em pelo menos um dos times (`+1 ponto`, apenas 1x).
     - `CLOSEST_POOL`: se nenhum participante cravou nenhum time no jogo, quem tiver a menor diferença absoluta no bolão ganha `+1 ponto`.
- **Recálculo automático**: alterar pesos ou regras nas configurações do bolão recalcula atomicamente todos os jogos já finalizados.

### 🔒 Anti-Cópia & Painel do Comissário
- **Trava de horário & sem empates**: palpites só podem ser enviados ou editados enquanto `status = 'OPEN'` e `NOW() < kickoff_at`, com `predicted_home_score != predicted_away_score`.
- **Modo de revelação configurável**: o comissário escolhe entre liberar palpites automaticamente no kickoff (`AUTO_ON_KICKOFF`) ou liberar manualmente jogo a jogo (`MANUAL_BY_ADMIN`) após o início da partida.
- **Gestão completa do bolão**: edição de confrontos/horários/status, encerramento manual de placar, promoção/remoção de membros e exclusão do bolão.

### 📱 Experiência Mobile-First & Convite Rápido
- **Envio em lote**: preencha vários palpites e salve todos juntos com `PUT /api/pools/:poolId/predictions/batch`.
- **Convite pelo WhatsApp**: compartilhamento formatado com código (`NFL-XXXX`), link direto (`/?join=CODIGO`) e prazo limite de entrada (`join_deadline`).

---

## Arquitetura do Monorepo

```text
nfl-friends-pickem/
├── packages/
│   └── shared/      # Tipos compartilhados, schemas Zod, catálogo dos 32 times da NFL e calculateGamePoints
├── apps/
│   ├── server/      # Cloudflare Worker (Hono) + Cloudflare D1 + Better Auth (Google OAuth) + migrations SQL
│   └── web/         # React 19 + Vite + TypeScript + Tailwind CSS + TanStack Query (PWA mobile-first + desktop)
└── package.json     # Bun workspaces
```

---

## Principais Rotas da API (Hono)

- `GET /api/health` — Healthcheck da API
- `GET /api/auth/providers` e `/api/auth/*` — Google OAuth via Better Auth (e dev bypass local em `localhost`)
- `GET /api/me` — Perfil do usuário autenticado
- `GET /api/pools` — Lista bolões em que o usuário participa
- `POST /api/pools` — Cria bolão (gera `invite_code`, hash PBKDF2-SHA256 da senha, `join_deadline`, `scoring_config` e sincroniza jogos iniciais na ESPN)
- `POST /api/pools/join` — Entra no bolão validando `invite_code`, `join_deadline` e senha
- `GET /api/pools/:poolId` — Detalhes do bolão, jogos (com filtro anti-cópia), membros e classificação
- `PATCH /api/pools/:poolId` e `DELETE /api/pools/:poolId` — Comissário atualiza configurações (com recálculo) ou exclui o bolão
- `PATCH /api/pools/:poolId/members/:userId` e `DELETE /api/pools/:poolId/members/:userId` — Promove/rebaixa comissários, remove membro ou sai do bolão (`me`)
- `GET /api/pools/:poolId/leaderboard` — Classificação geral ou filtrada por `?round=` / `?week=`
- `POST /api/pools/:poolId/sync` — Comissário força sincronização imediata com a ESPN
- `PUT /api/pools/:poolId/games/:gameId/prediction` e `PUT /api/pools/:poolId/predictions/batch` — Salva palpite individual ou em lote antes do kickoff
- `GET /api/pools/:poolId/games/:gameId/predictions` — Lista palpites respeitando trava de visibilidade
- `PATCH /api/pools/:poolId/games/:gameId` — Comissário edita confronto, kickoff, status ou liberação de palpites
- `POST /api/pools/:poolId/games/:gameId/finish` — Comissário encerra partida manualmente e grava pontuação via `db.batch`

---

## Desenvolvimento Local

### Pré-requisitos
- [Bun](https://bun.sh/) (v1.1+)
- Conta na Cloudflare (plano Free compatível) para deploy em produção

### Passo a passo

1. **Instalar dependências:**
   ```bash
   bun install
   ```

2. **Configurar variáveis de ambiente:**
   - Copie `.env.example` para `.env` (deixe `VITE_API_URL` vazio para usar o proxy `/api` do Vite).
   - Copie `apps/server/.dev.vars.example` para `apps/server/.dev.vars` (já inclui `DEV_AUTH_BYPASS=true` para login rápido em `http://localhost:5173`).

3. **Aplicar migrações SQL no D1 local:**
   ```bash
   bun run migrations:local
   ```

4. **Rodar backend e frontend (dois terminais):**
   ```bash
   bun run dev:server   # Worker + D1 local em http://127.0.0.1:8787
   bun run dev:web      # Vite em http://localhost:5173 (proxy /api -> 8787)
   ```

5. Acesse `http://localhost:5173`.

---

## Deploy (Cloudflare Workers + D1 — Free Tier)

1. Autentique o Wrangler e crie o banco D1 (caso ainda não exista):
   ```bash
   bunx wrangler login
   bunx wrangler d1 create nfl-friends-pickem --config apps/server/wrangler.jsonc
   ```

2. Atualize `account_id` e `database_id` em `apps/server/wrangler.jsonc`.

3. Aplique as migrações no D1 de produção:
   ```bash
   bun run migrations:remote
   ```

4. Configure os secrets no Worker:
   ```bash
   bunx wrangler secret put BETTER_AUTH_SECRET --config apps/server/wrangler.jsonc
   bunx wrangler secret put BETTER_AUTH_URL --config apps/server/wrangler.jsonc

   # Google OAuth (obrigatório em produção)
   bunx wrangler secret put GOOGLE_CLIENT_ID --config apps/server/wrangler.jsonc
   bunx wrangler secret put GOOGLE_CLIENT_SECRET --config apps/server/wrangler.jsonc
   ```
   No **Google Cloud Console**, cadastre em *Authorized redirect URIs*:
   ```text
   https://<sua-url>.workers.dev/api/auth/callback/google
   ```

5. Faça o build do frontend e publique Worker + Static Assets em domínio único:
   ```bash
   bun run deploy
   # Ou publique uma versão de preview antes:
   bun run deploy:preview
   ```

---

## Scripts Disponíveis

| Comando | Descrição |
| :--- | :--- |
| `bun run dev:server` | Inicia Cloudflare Worker + D1 local (`http://127.0.0.1:8787`) |
| `bun run dev:web` | Inicia Vite dev server (`http://localhost:5173`) |
| `bun run build` | Build de produção do frontend (`apps/web/dist`) |
| `bun run typecheck` | Checagem TypeScript estrita (`shared`, `server`, `web`) |
| `bun run test` | Executa testes Vitest (`shared` e `server`) |
| `bun run migrations:local` | Aplica migrações SQL no D1 local |
| `bun run migrations:remote` | Aplica migrações SQL no D1 de produção |
| `bun run deploy` | Build do frontend + deploy do Worker com Assets no Cloudflare |
| `bun run deploy:preview` | Build do frontend + upload de versão de preview no Cloudflare |

---

## Stack Tecnológica

- **Frontend:** React 19, Vite, TypeScript, Tailwind CSS, TanStack Query, React Router, Lucide Icons, Sonner
- **Backend:** Cloudflare Workers, Hono, Cloudflare D1 (SQLite), Better Auth (`kysely-d1`), Zod
- **Monorepo:** Bun workspaces (`@nfl-pickem/shared`, `@nfl-pickem/server`, `@nfl-pickem/web`)
