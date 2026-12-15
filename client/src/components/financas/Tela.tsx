// Peças comuns das telas de Finanças (2026-12-15): todas seguem a Visão geral.
// Cabeçalho com a data e o título, cartão azul de resumo e painéis arredondados.
import type { ComponentType, ReactNode } from "react";
import { Eye, EyeOff, LoaderCircle } from "lucide-react";
import { useWallet } from "@/components/financas/FinancasProvider";
import { cn } from "@/lib/utils";
import { VAULTS } from "@shared/financas/wallet";

export function ControlesFinanceiros() {
  const { vault, setVault, hideValues, toggleHideValues, syncing } = useWallet();
  return (
    <div className="fc-tools flex shrink-0 items-center gap-1.5">
      {syncing && <LoaderCircle aria-label="Sincronizando" className="h-4 w-4 animate-spin text-white/45" />}
      <div className="flex rounded-xl bg-[var(--i-s3)] p-0.5" role="group" aria-label="Cofre ativo">
        {VAULTS.map((opcao) => (
          <button
            key={opcao.id}
            type="button"
            onClick={() => setVault(opcao.id)}
            title={opcao.hint}
            aria-pressed={vault === opcao.id}
            className={cn(
              "min-h-11 rounded-[10px] px-2.5 text-xs font-semibold transition-colors",
              vault === opcao.id ? "bg-[var(--i-s1)] text-white shadow-sm" : "text-white/55 hover:text-white"
            )}
          >
            {opcao.label}
          </button>
        ))}
      </div>
      <button
        type="button"
        onClick={toggleHideValues}
        aria-pressed={hideValues}
        aria-label={hideValues ? "Mostrar valores" : "Esconder valores"}
        title={hideValues ? "Mostrar valores" : "Esconder valores"}
        className="grid h-11 w-11 place-items-center rounded-xl border border-[var(--i-linha)] bg-[var(--i-s1)] text-white/60 transition-colors hover:text-white"
      >
        {hideValues ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

/** Cabeçalho de toda tela: linha pequena em cima, título grande e os controles do cofre. */
export function Cabecalho({ sub, titulo, controles = true }: { sub: ReactNode; titulo: string; controles?: boolean }) {
  return (
    <div className="fc-page-head">
      <div className="min-w-0">
        <p>{sub}</p>
        <h1>{titulo}</h1>
      </div>
      {controles && <ControlesFinanceiros />}
    </div>
  );
}

type Valor = { rotulo: string; valor: ReactNode; nota?: ReactNode; tom?: "pos" | "neg" };

/** O cartão azul da Visão geral, para o resumo de cada tela. */
export function Heroi({
  rotulo,
  valor,
  nota,
  topo,
  itens = [],
  rodape = [],
  children,
}: {
  rotulo: string;
  valor: ReactNode;
  nota?: ReactNode;
  topo?: ReactNode;
  itens?: Valor[];
  rodape?: Valor[];
  children?: ReactNode;
}) {
  return (
    <section className="cv-hero" aria-label={rotulo}>
      <div className="cv-hero-top">
        <h2>{rotulo}</h2>
        {topo}
      </div>
      <p className="cv-big">{valor}</p>
      {nota && <p className="cv-note">{nota}</p>}
      {itens.length > 0 && (
        <div className="cv-split">
          {itens.map((i) => (
            <div key={i.rotulo}>
              <span>{i.rotulo}</span>
              <b className={i.tom ? `cv-${i.tom}` : undefined}>{i.valor}</b>
            </div>
          ))}
        </div>
      )}
      {children}
      {rodape.length > 0 && (
        <div className="cv-owe">
          {rodape.map((i) => (
            <div key={i.rotulo}>
              <span>{i.rotulo}</span>
              <b className={i.tom ? `cv-${i.tom}` : undefined}>{i.valor}</b>
              {i.nota && <small>{i.nota}</small>}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

/** Painel do mesmo jeito que "A pagar" e "Últimos lançamentos" da Visão geral. */
export function Painel({
  id,
  titulo,
  sub,
  aside,
  icone: Icone,
  className,
  children,
}: {
  id?: string;
  titulo: ReactNode;
  sub?: ReactNode;
  aside?: ReactNode;
  icone?: ComponentType<{ className?: string }>;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <section id={id} className={cn("fc-panel scroll-mt-20", className)}>
      <div className="fc-section-title">
        <div className="flex min-w-0 items-center gap-3">
          {Icone && (
            <span className="fc-panel-ico" aria-hidden>
              <Icone className="h-[18px] w-[18px]" />
            </span>
          )}
          <div className="min-w-0">
            <h2>{titulo}</h2>
            {sub && <p className="fc-panel-sub">{sub}</p>}
          </div>
        </div>
        {aside && <div className="fc-panel-aside">{aside}</div>}
      </div>
      {children}
    </section>
  );
}
