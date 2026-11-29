import { useMemo } from "react";
import { ArrowDownRight, ArrowUpRight, PiggyBank } from "lucide-react";
import { useWallet } from "@/components/financas/FinancasProvider";
import { calcularPulso } from "@shared/financas/ritmo";
import { formatBRL, getMonthLabel, todayInputValue } from "@shared/financas/wallet";

// Topo da Visão geral: a pergunta do dia ("quanto posso gastar?") primeiro,
// depois hoje, 7 dias e mês, e o quanto já foi guardado contra a meta.
export default function PulsoDoMes() {
  const { vaultMovimentos, investmentGoals } = useWallet();
  const hoje = todayInputValue();
  const meta = investmentGoals[hoje.slice(0, 7)] ?? 0;
  const p = useMemo(() => calcularPulso(vaultMovimentos, { hoje, meta }), [vaultMovimentos, hoje, meta]);

  const estourou = p.ritmo.podeGastarDia !== null && p.ritmo.folga < 0;
  const guardadoPct = meta > 0 ? Math.min(100, Math.max(0, (p.guardado.liquido / meta) * 100)) : 0;

  return (
    <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-bg)] p-5 shadow-sm">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            {getMonthLabel(hoje.slice(0, 7))} · faltam {p.ritmo.diasRestantes} {p.ritmo.diasRestantes === 1 ? "dia" : "dias"}
          </p>
          {p.ritmo.podeGastarDia === null ? (
            <>
              <h2 className="mt-1 text-lg font-bold text-[var(--text)]">Ainda não entrou dinheiro neste mês</h2>
              <p className="mt-1 text-sm text-[var(--text-muted)]">
                Quando o salário ou outra entrada cair, aparece aqui quanto dá para gastar por dia.
              </p>
            </>
          ) : (
            <>
              <p className="mt-1 text-sm font-medium text-[var(--text-muted)]">
                {estourou ? "O mês já passou do limite" : "Pode gastar por dia até o fim do mês"}
              </p>
              <p
                className={`mt-0.5 text-3xl font-bold tabular-nums tracking-tight sm:text-4xl ${
                  estourou ? "text-[var(--negative-value)]" : "text-[var(--text)]"
                }`}
              >
                {estourou ? formatBRL(p.ritmo.folga) : formatBRL(p.ritmo.podeGastarDia)}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--text-muted)]">
                {meta > 0
                  ? `Já descontada a meta de guardar ${formatBRL(meta)} no mês.`
                  : "Defina uma meta de guardar em Relatórios para ela entrar nesta conta."}{" "}
                No ritmo de agora, o mês fecha com {formatBRL(p.ritmo.projecaoMes)} de gastos.
              </p>
            </>
          )}

          <div className="mt-4">
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[var(--text)]">
                <PiggyBank className="h-3.5 w-3.5" aria-hidden />
                Guardado no mês
              </span>
              <span className="tabular-nums text-[var(--text-muted)]">
                {formatBRL(p.guardado.liquido)}
                {meta > 0 && ` de ${formatBRL(meta)}`}
              </span>
            </div>
            {meta > 0 && <div
              className="mt-1.5 h-2 overflow-hidden rounded-full bg-[var(--column-bg)]"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(guardadoPct)}
              aria-label="Meta de guardar do mês"
            >
              <div
                className="h-full rounded-full bg-gradient-to-r from-teal-400 to-teal-600 transition-[width] duration-500 ease-out"
                style={{ width: `${guardadoPct}%` }}
              />
            </div>}
            {p.guardado.resgatado > 0 && (
              <p className="mt-1 text-[11px] text-[var(--text-muted)]">
                {formatBRL(p.guardado.aplicado)} aplicado, {formatBRL(p.guardado.resgatado)} resgatado.
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 self-start sm:grid-cols-3">
          <Janela titulo="Hoje" saiu={p.hoje.saiu} entrou={p.hoje.entrou} />
          <Janela
            titulo="7 dias"
            saiu={p.semana.saiu}
            entrou={p.semana.entrou}
            variacao={p.semana.variacao}
          />
          <Janela titulo="No mês" saiu={p.mes.saiu} entrou={p.mes.entrou} />

          {p.topSemana.length > 0 && (
            <div className="rounded-xl bg-[var(--surface-muted)] p-3 sm:col-span-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                Onde foi nos últimos 7 dias
              </p>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {p.topSemana.map((item) => (
                  <li
                    key={item.categoria}
                    className="rounded-lg bg-[var(--surface-bg)] px-2 py-1 text-xs ring-1 ring-[var(--border-subtle)]"
                  >
                    <span className="font-semibold text-[var(--text)]">{item.categoria}</span>{" "}
                    <span className="tabular-nums text-[var(--text-muted)]">{formatBRL(item.valor)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function Janela({
  titulo,
  saiu,
  entrou,
  variacao,
}: {
  titulo: string;
  saiu: number;
  entrou: number;
  variacao?: number | null;
}) {
  const subiu = (variacao ?? 0) > 0;
  const comparacao =
    variacao !== undefined && variacao !== null ? (
      <p
        className={`inline-flex items-center gap-0.5 text-[11px] font-semibold tabular-nums ${
          subiu ? "text-[var(--negative-value)]" : "text-[var(--income-tag-text)]"
        }`}
        title="Gastos comparados com os 7 dias anteriores"
      >
        {subiu ? <ArrowUpRight className="h-3 w-3" aria-hidden /> : <ArrowDownRight className="h-3 w-3" aria-hidden />}
        {Math.abs(Math.round(variacao))}% vs 7 dias antes
      </p>
    ) : null;

  // No celular cada janela é uma linha (título à esquerda, valores à direita); do sm para cima, três colunas.
  return (
    <div className="flex min-w-0 items-center justify-between gap-3 rounded-xl bg-[var(--surface-muted)] px-3 py-2.5 sm:block sm:p-3">
      <div className="min-w-0">
        <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">{titulo}</p>
        {comparacao && <div className="sm:hidden">{comparacao}</div>}
      </div>
      <div className="min-w-0 text-right sm:text-left">
        <p className="truncate text-sm font-bold tabular-nums text-[var(--text)] sm:mt-1 sm:text-base">{formatBRL(saiu)}</p>
        <p className="truncate text-[11px] tabular-nums text-[var(--income-tag-text)]">+{formatBRL(entrou)}</p>
      </div>
      {comparacao && <div className="mt-1 hidden sm:block">{comparacao}</div>}
    </div>
  );
}
