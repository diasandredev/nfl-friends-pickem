import React, { useState } from 'react';
import { Flame, ShieldCheck, Sparkles, Trophy, Users } from 'lucide-react';
import { getTeamLogoUrl } from '@nfl-pickem/shared';
import { toast } from 'sonner';
import { NflBrandMark } from '@/components/NflBrandMark';
import { useAuth } from '@/contexts/AuthContext';

const DEV_PERSONAS = [
  { email: 'andre@dev.local', name: 'André (Comissário)' },
  { email: 'maria@dev.local', name: 'Maria (Amiga)' },
  { email: 'lucas@dev.local', name: 'Lucas (Amigo)' },
];

export const LoginPage: React.FC = () => {
  const { isGoogleEnabled, isDevBypassEnabled, loginWithGoogle, devLogin } = useAuth();
  const [loadingGoogle, setLoadingGoogle] = useState(false);
  const [loadingDevEmail, setLoadingDevEmail] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setLoadingGoogle(true);
    try {
      const redirectTo = window.location.pathname + window.location.search;
      await loginWithGoogle(redirectTo || '/');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Erro ao conectar com o Google.');
      setLoadingGoogle(false);
    }
  };

  const handleDevLogin = async (email: string, name: string) => {
    setLoadingDevEmail(email);
    try {
      await devLogin(email, name);
      toast.success(`Logado como ${name}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Falha no login local.');
    } finally {
      setLoadingDevEmail(null);
    }
  };

  return (
    <div className="stadium-bg flex min-h-screen flex-col justify-between px-4 py-8 sm:px-6">
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center py-4">
        <div className="broadcast-card w-full overflow-hidden rounded-3xl">
          <div className="grid md:grid-cols-[1.2fr_0.95fr]">
            {/* Left Overview */}
            <div className="border-b border-[#222936] p-6 sm:p-9 md:border-b-0 md:border-r">
              <div className="flex items-center gap-3">
                <NflBrandMark size="md" />
                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#2A3344] bg-[#181D27] px-2.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-widest text-slate-300">
                    <Trophy className="h-3 w-3 text-amber-400" /> NFL Friends Sweepstakes
                  </span>
                  <div className="mt-1 font-mono text-[11px] uppercase tracking-wider text-slate-500">
                    Bolão Oficial entre Amigos
                  </div>
                </div>
              </div>

              <h1 className="mt-5 font-display text-4xl font-extrabold uppercase leading-[0.94] tracking-wide text-white sm:text-5xl">
                Palpites da NFL <span className="text-amber-400">com Placares Reais</span>
              </h1>

              <p className="mt-3 max-w-lg text-sm leading-relaxed text-slate-400">
                Crie ligas privadas de Temporada Regular ou Playoffs, trave palpites no kickoff
                com sincronização da ESPN e acompanhe o ranking da galera.
              </p>

              {/* Clean Flat Scoreboard Example Card */}
              <div className="mt-6 overflow-hidden rounded-2xl border border-[#222936] bg-[#0D1017]">
                <div className="flex items-center justify-between border-b border-[#222936] bg-[#141923] px-3.5 py-2">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-300">
                    Exemplo • AFC Championship
                  </span>
                  <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                    <Flame className="h-3 w-3" /> +7 PTS
                  </span>
                </div>
                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 px-4 py-3.5">
                  <div className="flex items-center gap-2.5">
                    <div className="relative flex h-10 w-10 items-center justify-center overflow-hidden rounded-lg border border-[#262E3D] bg-[#181D27] p-1">
                      <span className="absolute inset-y-0 left-0 w-[3px] bg-[#00338D]" />
                      <img
                        src={getTeamLogoUrl('BUF') ?? ''}
                        alt="BUF"
                        className="h-full w-full object-contain"
                      />
                    </div>
                    <div>
                      <div className="font-display text-base font-extrabold uppercase text-white">
                        Bills
                      </div>
                      <div className="font-mono text-[10px] text-slate-400">Palpite: 24</div>
                    </div>
                  </div>
                  <div className="tabular-nums-mono rounded-lg border border-[#222936] bg-[#141923] px-3 py-1 text-center text-base font-extrabold text-white">
                    24 - 27
                  </div>
                  <div className="flex flex-row-reverse items-center gap-2.5 text-right">
                    <div className="relative flex h-10 w-10 items-center justify-center overflow-hidden rounded-lg border border-white/60 bg-[#181D27] p-1">
                      <span className="absolute inset-y-0 right-0 w-[3px] bg-[#E31837]" />
                      <img
                        src={getTeamLogoUrl('KC') ?? ''}
                        alt="KC"
                        className="h-full w-full object-contain"
                      />
                    </div>
                    <div>
                      <div className="font-display text-base font-extrabold uppercase text-white">
                        Chiefs
                      </div>
                      <div className="font-mono text-[10px] text-emerald-400">Palpite: 27</div>
                    </div>
                  </div>
                </div>
              </div>

              <div className="mt-5 grid gap-2.5 text-xs text-slate-300 sm:grid-cols-3">
                <div className="flex items-start gap-2 rounded-xl border border-[#222936] bg-[#0D1017] p-3">
                  <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                  <span>
                    <strong className="text-white">Até 7 pts:</strong> +3 vencedor, +4 cravado ou
                    bônus de margem.
                  </span>
                </div>
                <div className="flex items-start gap-2 rounded-xl border border-[#222936] bg-[#0D1017] p-3">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                  <span>
                    <strong className="text-white">Anti-cópia:</strong> palpites ocultos até o
                    kickoff ou liberação manual.
                  </span>
                </div>
                <div className="flex items-start gap-2 rounded-xl border border-[#222936] bg-[#0D1017] p-3">
                  <Users className="mt-0.5 h-4 w-4 shrink-0 text-sky-400" />
                  <span>
                    <strong className="text-white">ESPN Sync:</strong> calendário e placares reais
                    automáticos.
                  </span>
                </div>
              </div>
            </div>

            {/* Auth Action Right */}
            <div className="flex flex-col justify-center bg-[#0E1219] p-6 sm:p-9">
              <div className="text-center md:text-left">
                <p className="font-mono text-[11px] font-bold uppercase tracking-widest text-slate-400">
                  Acesso Exclusivo
                </p>
                <h2 className="mt-1 font-display text-3xl font-extrabold uppercase tracking-wide text-white">
                  Entrar na Liga
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  Use sua conta Google para criar bolões ou entrar com código e senha.
                </p>
              </div>

              <button
                type="button"
                disabled={loadingGoogle || !isGoogleEnabled}
                onClick={handleGoogleLogin}
                className="mt-6 flex min-h-[48px] w-full items-center justify-center gap-3 rounded-xl bg-white px-4 py-3 text-sm font-bold text-[#0B0D11] transition hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                {loadingGoogle ? 'Redirecionando...' : 'Continuar com Google'}
              </button>

              {!isGoogleEnabled ? (
                <p className="mt-2.5 text-center text-[11px] text-amber-300/90 md:text-left">
                  Configure <code className="font-mono">GOOGLE_CLIENT_ID</code> e{' '}
                  <code className="font-mono">GOOGLE_CLIENT_SECRET</code> no Worker para ativar o
                  OAuth em produção.
                </p>
              ) : null}

              {isDevBypassEnabled ? (
                <div className="mt-6 border-t border-[#222936] pt-5">
                  <div className="mb-2.5 flex items-center justify-between">
                    <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Modo Local (Dev Bypass)
                    </span>
                    <span className="rounded border border-[#262E3D] bg-[#161B24] px-1.5 py-0.5 font-mono text-[10px] text-emerald-400">
                      localhost
                    </span>
                  </div>
                  <div className="space-y-2">
                    {DEV_PERSONAS.map((p) => (
                      <button
                        key={p.email}
                        type="button"
                        disabled={loadingDevEmail !== null}
                        onClick={() => handleDevLogin(p.email, p.name)}
                        className="flex min-h-[42px] w-full items-center justify-between rounded-xl border border-[#262E3D] bg-[#141923] px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-[#3A475E] hover:bg-[#1A2130]"
                      >
                        <span>{p.name}</span>
                        <span className="font-mono text-[11px] text-slate-400">
                          {loadingDevEmail === p.email ? 'Entrando...' : p.email}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      </div>

      <footer className="mt-4 text-center font-mono text-[11px] text-slate-500">
        NFL Friends Sweepstakes • Cloudflare Workers + D1
      </footer>
    </div>
  );
};
