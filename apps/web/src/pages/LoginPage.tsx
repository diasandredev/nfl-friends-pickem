import React, { useState } from 'react';
import { CalendarDays, Lock, Trophy } from 'lucide-react';
import { toast } from 'sonner';
import { FootballFieldBackdrop } from '@/components/FootballFieldBackdrop';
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
    <div className="relative flex min-h-screen items-center justify-center px-4 py-10">
      <FootballFieldBackdrop />

      <div className="animate-fade-up relative z-10 w-full max-w-[440px]">
        <div className="overflow-hidden rounded-2xl border border-[#263242] bg-[#0E131B]/95 shadow-2xl backdrop-blur-md">
          {/* Brand Header */}
          <div className="border-b border-[#222936] px-6 pb-6 pt-7 sm:px-8">
            <div className="flex items-center gap-3.5">
              <NflBrandMark size="md" />
              <div>
                <h1 className="font-display text-2xl font-extrabold uppercase leading-none tracking-wide text-white sm:text-3xl">
                  NFL Friends Pick&apos;em
                </h1>
                <p className="mt-1 font-mono text-[11px] uppercase tracking-widest text-amber-400">
                  Temporada Regular &amp; Playoffs
                </p>
              </div>
            </div>

            <p className="mt-4 text-sm leading-relaxed text-slate-400">
              Crie ligas privadas com seus amigos, envie palpites antes do kickoff e dispute o
              ranking oficial a cada rodada.
            </p>
          </div>

          {/* Highlights */}
          <div className="divide-y divide-[#222936] border-b border-[#222936] bg-[#0E1219] px-6 sm:px-8">
            <div className="flex items-center gap-3 py-3 text-xs text-slate-300">
              <Trophy className="h-4 w-4 shrink-0 text-amber-400" />
              <span>
                <strong className="text-white">Pontuação por precisão:</strong> vencedor, placar
                cravado e margem.
              </span>
            </div>
            <div className="flex items-center gap-3 py-3 text-xs text-slate-300">
              <Lock className="h-4 w-4 shrink-0 text-emerald-400" />
              <span>
                <strong className="text-white">Palpites anti-cópia:</strong> ocultos até o kickoff
                ou liberação do comissário.
              </span>
            </div>
            <div className="flex items-center gap-3 py-3 text-xs text-slate-300">
              <CalendarDays className="h-4 w-4 shrink-0 text-sky-400" />
              <span>
                <strong className="text-white">Calendário oficial:</strong> jogos e resultados
                sincronizados via ESPN.
              </span>
            </div>
          </div>

          {/* Auth Action */}
          <div className="px-6 py-6 sm:px-8">
            <button
              type="button"
              disabled={loadingGoogle || !isGoogleEnabled}
              onClick={handleGoogleLogin}
              className="flex min-h-[48px] w-full items-center justify-center gap-3 rounded-xl bg-white px-4 py-3 text-sm font-bold text-[#0B0D11] transition hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-50"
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

            <p className="mt-3 text-center text-[11px] text-slate-500">
              Entre com sua conta Google para criar um bolão ou entrar com código de convite.
            </p>

            {!isGoogleEnabled ? (
              <p className="mt-2.5 text-center text-[11px] text-amber-300/90">
                Configure <code className="font-mono">GOOGLE_CLIENT_ID</code> e{' '}
                <code className="font-mono">GOOGLE_CLIENT_SECRET</code> para ativar o login Google.
              </p>
            ) : null}

            {isDevBypassEnabled ? (
              <div className="mt-5 border-t border-[#222936] pt-4">
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Modo Local (Dev)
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
                      className="flex min-h-[40px] w-full items-center justify-between rounded-xl border border-[#262E3D] bg-[#141923] px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:border-[#3A475E] hover:bg-[#1A2130]"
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
  );
};
