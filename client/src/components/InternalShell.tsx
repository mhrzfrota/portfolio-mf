import { useEffect, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { ArrowUpRight, CalendarDays, Clapperboard, KanbanSquare, Moon, Radar as RadarIcon, Wallet } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/contexts/AuthContext";
import InternalAccount from "./InternalAccount";

export const ABAS = [
  { href: "/calendario", nome: "Calendário", icone: CalendarDays, dica: "Agenda e lembretes" },
  { href: "/plano", nome: "Plano", icone: KanbanSquare, dica: "Ideias, a fazer e feito" },
  { href: "/financas", nome: "Finanças", icone: Wallet, dica: "Dinheiro e compras do iPhone" },
  { href: "/conteudo", nome: "Conteúdo", icone: Clapperboard, dica: "O post da semana e os orgânicos" },
  { href: "/noite", nome: "Noite", icone: Moon, dica: "Relatório da noite" },
  { href: "/radar", nome: "Radar", icone: RadarIcon, dica: "Prospecção" },
] as const;

/**
 * Casca do sistema interno. Em qualquer tela, uma barra fina no topo (marca, a aba
 * aberta, ver o portfólio e a conta) e um dock flutuante embaixo, ao alcance do
 * polegar no celular e do olhar no computador, com a pílula azul que desliza até a
 * aba ativa. `escuro` liga o tema escuro (Finanças); o resto segue o tema claro.
 */
export default function InternalShell({ title, children, escuro = false }: { title: string; children: ReactNode; escuro?: boolean }) {
  const [local] = useLocation();
  const { papel } = useAuth();
  const abas = papel === "parceiro" ? ABAS.filter((aba) => aba.href === "/radar") : ABAS;
  const ativa = Math.max(0, abas.findIndex((aba) => local.startsWith(aba.href) || local.startsWith(`/dev${aba.href}`)));
  const Atual = abas[ativa]?.icone;

  useEffect(() => {
    const anterior = document.title;
    document.title = `${title} · MF`;
    return () => {
      document.title = anterior;
    };
  }, [title]);

  return (
    <div
      className={cn(
        "interno min-h-dvh bg-[var(--i-bg)] font-sans text-white antialiased",
        escuro ? "interno-escuro [color-scheme:dark]" : "[color-scheme:light]",
      )}
    >
      <header className="sticky top-0 z-40 border-b border-[var(--i-linha)] bg-[var(--i-bg)]/85 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-[1680px] items-center gap-3 px-4 sm:px-6">
          <Link
            href={papel === "parceiro" ? "/radar" : "/"}
            title="Voltar ao portfólio"
            className="cor-forte grid h-8 w-8 shrink-0 place-items-center rounded-[10px] bg-[#0C2AFE] text-[12px] font-bold text-white shadow-[0_6px_16px_-6px_rgba(12,42,254,0.7)] transition-transform hover:scale-105"
          >
            MF
          </Link>
          <div className="flex min-w-0 items-center gap-2">
            {Atual && <Atual size={17} strokeWidth={2} className="shrink-0 text-white/55" aria-hidden />}
            <span className="truncate text-[15px] font-semibold tracking-tight">{abas[ativa]?.nome ?? "Interno"}</span>
          </div>
          <div className="ml-auto flex items-center gap-1">
            <Link
              href="/"
              className="hidden h-8 items-center gap-1.5 rounded-lg px-2.5 text-[13px] text-white/55 transition-colors hover:bg-white/[0.06] hover:text-white sm:flex"
            >
              <ArrowUpRight size={15} /> Ver o portfólio
            </Link>
            <InternalAccount compacto />
          </div>
        </div>
      </header>

      <main className="px-4 pb-32 pt-4 sm:px-6 lg:pt-6">
        <div className="mx-auto max-w-[1680px]">{children}</div>
      </main>

      {/* Dock (todas as telas) */}
      {abas.length > 1 && (
        <nav
          aria-label="Ferramentas"
          className="fixed inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-40 mx-auto max-w-[620px] rounded-[22px] border border-[rgba(255,255,255,0.08)] bg-[rgba(17,19,25,0.92)] p-1.5 shadow-[0_18px_40px_-12px_rgba(8,10,16,0.55)] backdrop-blur-xl"
        >
          <div className="relative grid" style={{ gridTemplateColumns: `repeat(${abas.length}, minmax(0, 1fr))` }}>
            <span
              aria-hidden
              className="absolute inset-y-0 left-0 rounded-[16px] bg-[#0C2AFE] shadow-[0_8px_20px_-8px_rgba(12,42,254,0.9)] transition-transform duration-500 ease-[cubic-bezier(0.34,1.4,0.64,1)]"
              style={{ width: `${100 / abas.length}%`, transform: `translateX(${ativa * 100}%)` }}
            />
            {abas.map(({ href, nome, icone: Icone, dica }, i) => (
              <Link
                key={href}
                href={href}
                title={dica}
                aria-current={i === ativa ? "page" : undefined}
                className={cn(
                  "dock-item group relative flex h-14 flex-col items-center justify-center gap-1 rounded-[16px] text-[11px] font-medium transition-colors max-[359px]:text-[9px] max-[359px]:tracking-[-0.03em]",
                  i === ativa ? "dock-ativo" : "",
                )}
              >
                <Icone size={20} strokeWidth={2} className="transition-transform duration-300 group-hover:-translate-y-0.5" />
                {nome}
              </Link>
            ))}
          </div>
        </nav>
      )}
    </div>
  );
}
