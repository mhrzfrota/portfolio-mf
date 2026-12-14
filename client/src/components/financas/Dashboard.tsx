import { Link } from "wouter";
import { useMemo, useState, type CSSProperties, type ReactNode } from "react";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  ChevronRight,
  PieChart,
  Receipt,
  RefreshCw,
  Star,
} from "lucide-react";
import { useWallet } from "./FinancasProvider";
import PulsoDoMes from "./PulsoDoMes";
import { BancosConectados, useBancos } from "./Bancos";
import Simulador from "./Simulador";
import { pagamentosPrevistos } from "@shared/financas/simulacao";
import { distribuicao, resumirBancos, totaisDaCarteira, type ResumoBanco } from "@shared/financas/carteira";
import {
  addDaysToInputDate,
  clampMonthKey,
  formatBRL,
  formatDate,
  getCardDate,
  getInitialMonthKey,
  getMonthLabel,
  START_MONTH_KEY,
  summarizeMonth,
  todayInputValue,
  type ColumnId,
  type WalletCard,
} from "@shared/financas/wallet";
import "./dashboard.css";

// Visão geral redesenhada em 2026-12-14, no estilo dos apps de banco: na frente
// só o que o Matheus quer ver de relance (quanto tem, quanto deve, em qual banco
// e o que vence). Simulador, pulso do mês, categorias e conexões ficam em
// "Meu mês em detalhes".

const COLUMN_BADGE: Record<ColumnId, { label: string; className: string }> = {
  income: {
    label: "Receita",
    className: "bg-[var(--income-tag-bg)] text-[var(--income-tag-text)] ring-[var(--income-tag-ring)]",
  },
  expense: {
    label: "Gasto",
    className: "bg-[var(--expense-tag-bg)] text-[var(--expense-tag-text)] ring-[var(--expense-tag-ring)]",
  },
  debt: {
    label: "Dívida",
    className: "bg-[var(--debt-tag-bg)] text-[var(--debt-tag-text)] ring-[var(--debt-tag-ring)]",
  },
};

const A_PAGAR_VISIVEIS = 4;
const quando = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
const diaMes = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short" });

function dataPrevista(card: WalletCard) {
  return card.dueDate ?? getCardDate(card);
}

function venceEm(data: string | null, hoje: string): string {
  if (!data) return "Sem vencimento";
  if (data < hoje) return "Venceu " + diaMes.format(new Date(data + "T12:00:00"));
  if (data === hoje) return "Vence hoje";
  if (data === addDaysToInputDate(hoje, 1)) return "Vence amanhã";
  return "Vence " + diaMes.format(new Date(data + "T12:00:00"));
}

export default function Dashboard({ base, controles }: { base: string; controles: ReactNode }) {
  const { vaultCards: cards, vault, hideValues, syncError } = useWallet();
  const b = useBancos();
  const hoje = todayInputValue();
  const previa = base.startsWith("/dev/");

  const links = b.links.filter((link) => link.vault === vault);
  const bancosPorId = new Map(links.map((link) => [link.id, link.bank_name]));
  const contas = b.contas.filter((conta) => bancosPorId.has(conta.link_id));
  const investimentos = b.investimentos.filter((i) => bancosPorId.has(i.link_id));
  const bancos = resumirBancos(links, contas, investimentos);
  const fatias = new Map(distribuicao(bancos).map((d) => [d.id, d.fatia]));

  const itens = pagamentosPrevistos(
    contas.map((conta) => {
      const banco = bancosPorId.get(conta.link_id);
      const nome = banco && !conta.name.toLocaleLowerCase().includes(banco.toLocaleLowerCase()) ? banco + " · " + conta.name : conta.name;
      return { ...conta, name: nome };
    }),
    cards,
    hoje
  );
  const totais = totaisDaCarteira(bancos, itens);
  const saldo = bancos.length ? totais.emConta : null;

  const ultima = links
    .map((l) => l.last_sync_at)
    .filter((d): d is string => Boolean(d))
    .sort()
    .at(0);
  const incompleto = b.indisponivel || b.aviso?.tom === "erro" || links.some((l) => !l.last_sync_at || l.last_error);
  const semBancos = b.carregado && !b.indisponivel && links.length === 0;
  const carregando = !b.carregado;

  const recentes = cards
    .filter((c) => c.column !== "debt" && getCardDate(c) <= hoje)
    .sort((x, y) => getCardDate(y).localeCompare(getCardDate(x)) || y.createdAt.localeCompare(x.createdAt))
    .slice(0, 5);

  const [verTodosAPagar, setVerTodosAPagar] = useState(false);
  const aPagarVisiveis = verTodosAPagar ? itens : itens.slice(0, A_PAGAR_VISIVEIS);

  return (
    <div className="fc-dashboard">
      <div className="fc-page-head">
        <div>
          <p>{new Intl.DateTimeFormat("pt-BR", { weekday: "long", day: "numeric", month: "long" }).format(new Date())}</p>
          <h1>Minha carteira</h1>
        </div>
        {controles}
      </div>

      {syncError && (
        <p className="fc-notice" role="alert">
          Alguns lançamentos não puderam ser carregados. Confira sua conexão.
        </p>
      )}

      {/* ── Quanto tenho e quanto devo ─────────────────────────────── */}
      <section className="cv-hero" aria-labelledby="cv-tenho">
        <div className="cv-hero-top">
          <h2 id="cv-tenho">Você tem</h2>
          <button
            type="button"
            className="cv-sync"
            onClick={() => void (previa ? b.carregar() : b.atualizar())}
            disabled={b.atualizando || carregando}
            aria-label="Atualizar saldos dos bancos"
          >
            <RefreshCw size={14} className={b.atualizando ? "animate-spin" : ""} aria-hidden />
            <span>
              {b.atualizando
                ? "Atualizando"
                : previa
                  ? "Dados de exemplo"
                  : incompleto
                    ? "Algum banco não atualizou"
                    : ultima
                      ? "Atualizado " + quando.format(new Date(ultima))
                      : "Atualizar"}
            </span>
          </button>
        </div>

        <p className="cv-big">
          {carregando ? <span className="cv-skel" aria-label="Carregando" /> : semBancos || b.indisponivel ? "—" : formatBRL(totais.tenho)}
        </p>

        {bancos.length > 0 && (
          <>
            <div className="cv-split">
              <div>
                <span>Em conta</span>
                <b>{formatBRL(totais.emConta)}</b>
              </div>
              <div>
                <span>Guardado</span>
                <b>{formatBRL(totais.guardado)}</b>
              </div>
            </div>
            <div className="cv-bar" role="img" aria-label={"Distribuição: " + bancos.map((x) => `${x.nome} ${Math.round((fatias.get(x.id) ?? 0) * 100)}%`).join(", ")}>
              {bancos.map((x) => {
                const f = fatias.get(x.id) ?? 0;
                return f > 0 ? <i key={x.id} style={{ flexGrow: f, background: x.marca.barra }} /> : null;
              })}
            </div>
            <ul className="cv-legend">
              {bancos.map((x) => (
                <li key={x.id}>
                  <i style={{ background: x.marca.barra }} />
                  {x.nome}
                  <span>{hideValues ? "••" : Math.round((fatias.get(x.id) ?? 0) * 100) + "%"}</span>
                </li>
              ))}
            </ul>
          </>
        )}

        <div className="cv-owe">
          <div>
            <span>Você deve</span>
            <b className={totais.devo > 0 ? "cv-neg" : ""}>{carregando ? "…" : formatBRL(totais.devo)}</b>
            <small>{itens.length ? `${itens.length} ${itens.length === 1 ? "conta a pagar" : "contas a pagar"}` : "Nada a pagar"}</small>
          </div>
          <div>
            <span>Sobra depois de pagar</span>
            <b className={totais.sobra < 0 ? "cv-neg" : "cv-pos"}>{carregando || semBancos ? "…" : formatBRL(totais.sobra)}</b>
            <small>{totais.sobra < 0 ? "Falta dinheiro para tudo" : "Livre para usar ou guardar"}</small>
          </div>
        </div>
      </section>

      {semBancos && (
        <div className="fc-banks">
          <BancosConectados b={b} base={base} />
        </div>
      )}
      {b.indisponivel && (
        <p className="fc-hint" role="alert">
          Não foi possível carregar seus bancos.{" "}
          <button className="underline" onClick={b.carregar}>
            Tentar novamente
          </button>
        </p>
      )}

      {/* ── Bancos ─────────────────────────────────────────────────── */}
      {bancos.length > 0 && (
        <section aria-labelledby="cv-bancos">
          <div className="fc-section-title cv-title">
            <h2 id="cv-bancos">Seus bancos</h2>
            <Link href={base + "/ajustes#bancos"}>
              Gerenciar <ChevronRight size={16} />
            </Link>
          </div>
          <div className="cv-banks">
            {bancos.map((x) => (
              <CartaoBanco key={x.id} banco={x} hoje={hoje} />
            ))}
          </div>
        </section>
      )}

      {/* ── A pagar ────────────────────────────────────────────────── */}
      <section className="fc-panel" aria-labelledby="cv-apagar">
        <div className="fc-section-title">
          <h2 id="cv-apagar">A pagar</h2>
          <Link href={base + "/lancamentos"}>
            Lançar conta <ChevronRight size={16} />
          </Link>
        </div>
        {itens.length ? (
          <>
            <ul className="cv-bills">
              {aPagarVisiveis.map((item) => {
                const atrasada = item.data !== null && item.data < hoje;
                return (
                  <li key={item.id}>
                    <span className={atrasada ? "cv-bill-ico atrasada" : "cv-bill-ico"}>
                      <CalendarClock size={17} aria-hidden />
                    </span>
                    <div>
                      <strong>{item.nome}</strong>
                      <small className={atrasada ? "cv-neg" : ""}>{venceEm(item.data, hoje)}</small>
                    </div>
                    <b>{formatBRL(item.valor)}</b>
                  </li>
                );
              })}
            </ul>
            {itens.length > A_PAGAR_VISIVEIS && (
              <button type="button" className="cv-more" onClick={() => setVerTodosAPagar((v) => !v)}>
                {verTodosAPagar ? "Mostrar menos" : `Ver mais ${itens.length - A_PAGAR_VISIVEIS}`}
              </button>
            )}
          </>
        ) : (
          <p className="fc-hint">Nenhuma fatura ou conta em aberto.</p>
        )}
      </section>

      {/* ── Últimos lançamentos ───────────────────────────────────── */}
      <section className="fc-panel">
        <div className="fc-section-title">
          <h2>Últimos lançamentos</h2>
          <Link href={base + "/lancamentos"}>
            Ver todos <ChevronRight size={16} />
          </Link>
        </div>
        {recentes.length ? (
          <ul>
            {recentes.map((card) => {
              const entrada = card.column === "income";
              const Icon = entrada ? ArrowDownLeft : ArrowUpRight;
              return (
                <li key={card.id} className="fc-movement">
                  <span className={entrada ? "fc-icon entrada" : "fc-icon"}>
                    <Icon size={17} />
                  </span>
                  <div>
                    <strong>{card.title}</strong>
                    <small>{formatDate(getCardDate(card))}</small>
                  </div>
                  <b className={entrada ? "fc-positive" : ""}>
                    {entrada ? "+" : "−"} {formatBRL(card.amount)}
                  </b>
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="fc-hint">Os lançamentos deste cofre aparecerão aqui.</p>
        )}
      </section>

      <Detalhes base={base} cards={cards} saldo={saldo} itens={itens} b={b} />
    </div>
  );
}

function CartaoBanco({ banco, hoje }: { banco: ResumoBanco; hoje: string }) {
  const estilo = {
    "--cv-c1": banco.marca.cor,
    "--cv-c2": banco.marca.cor2,
    "--cv-tinta": banco.marca.tinta,
  } as CSSProperties;
  return (
    <article className="cv-bank" style={estilo}>
      <div className="cv-bank-top">
        <span className="cv-mono" aria-hidden>
          {banco.nome.trim().charAt(0).toUpperCase()}
        </span>
        <h3>{banco.nome}</h3>
        {banco.principal && (
          <span className="cv-chip">
            <Star size={11} aria-hidden /> Principal
          </span>
        )}
      </div>
      <div className="cv-bank-main">
        <span>Em conta</span>
        <b>{formatBRL(banco.emConta)}</b>
      </div>
      <dl className="cv-bank-foot">
        <div>
          <dt>Guardado</dt>
          <dd>{formatBRL(banco.guardado)}</dd>
        </div>
        <div>
          <dt>Fatura</dt>
          <dd>{banco.fatura > 0 ? formatBRL(banco.fatura) : "Sem fatura"}</dd>
          {banco.fatura > 0 && banco.vencimento && <small>{venceEm(banco.vencimento, hoje)}</small>}
        </div>
      </dl>
    </article>
  );
}

function Detalhes({
  base,
  cards,
  saldo,
  itens,
  b,
}: {
  base: string;
  cards: WalletCard[];
  saldo: number | null;
  itens: ReturnType<typeof pagamentosPrevistos>;
  b: ReturnType<typeof useBancos>;
}) {
  const { vault, hideValues, investmentGoals } = useWallet();
  const hoje = todayInputValue();
  const limite = addDaysToInputDate(hoje, 30);
  const proximos = cards
    .filter((c) => dataPrevista(c) > hoje && dataPrevista(c) <= limite)
    .sort((x, y) => dataPrevista(x).localeCompare(dataPrevista(y)))
    .slice(0, 8);
  const aReceber = cards
    .filter((c) => c.column === "income" && getCardDate(c) > hoje && getCardDate(c) <= limite)
    .reduce((total, c) => total + c.amount, 0);
  const aPagar = itens.filter((i) => i.data && i.data >= hoje && i.data <= limite).reduce((total, item) => total + item.valor, 0);
  const [selectedMonth, setSelectedMonth] = useState(getInitialMonthKey);
  const monthSummary = useMemo(
    () => summarizeMonth(cards, selectedMonth, investmentGoals[selectedMonth] ?? 0),
    [cards, investmentGoals, selectedMonth]
  );
  const expenseByCategory = useMemo(() => {
    const map = new Map<string, number>();
    for (const card of monthSummary.cards) {
      if (card.column !== "expense") continue;
      const category = card.category ?? "Outros";
      map.set(category, (map.get(category) ?? 0) + card.amount);
    }
    return Array.from(map.entries()).sort((x, y) => y[1] - x[1]);
  }, [monthSummary.cards]);
  const maxCategory = expenseByCategory[0]?.[1] ?? 1;

  return (
    <details className="fc-more">
      <summary>
        <PieChart size={19} /> Meu mês em detalhes <ChevronRight size={18} />
      </summary>
      <div className="fc-details-grid">
        <Simulador key={vault} saldo={saldo} itens={itens} oculto={hideValues} />
        <PulsoDoMes />
        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-bg)] p-5 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                <Receipt className="h-3.5 w-3.5" aria-hidden /> Resumo do mês
              </p>
              <h2 className="text-lg font-bold text-[var(--text)]">{getMonthLabel(selectedMonth)}</h2>
            </div>
            <input
              aria-label="Mês do resumo"
              type="month"
              min={START_MONTH_KEY}
              value={selectedMonth}
              onChange={(event) => setSelectedMonth(clampMonthKey(event.target.value || getInitialMonthKey()))}
              className="h-10 rounded-lg border border-[var(--border-subtle)] bg-[var(--input-bg)] px-3 text-sm font-semibold text-[var(--text)] outline-none focus:border-teal-400 focus:ring-2 focus:ring-teal-400/30"
            />
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <MiniStat label="Receitas" value={monthSummary.income} />
            <MiniStat label="Gastos" value={monthSummary.expense} />
            <MiniStat label="Dívidas" value={monthSummary.debt} />
            <MiniStat label="Saldo do mês" value={monthSummary.balance} highlightNegative />
          </div>
        </section>

        <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-bg)] p-5 shadow-sm">
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                <PieChart className="h-3.5 w-3.5" aria-hidden /> Para onde foi o dinheiro
              </p>
              <h2 className="text-lg font-bold text-[var(--text)]">Gastos por categoria · {getMonthLabel(selectedMonth)}</h2>
            </div>
            <Link
              href={base + "/relatorios"}
              className="whitespace-nowrap rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--text-muted)] transition-colors hover:bg-[var(--control-bg-hover)] hover:text-[var(--text)]"
            >
              Ver relatórios
            </Link>
          </div>
          {expenseByCategory.length === 0 ? (
            <p className="mt-4 rounded-xl border border-dashed border-[var(--border-subtle)] px-3 py-4 text-sm text-[var(--text-muted)]">
              Nenhum gasto neste mês ainda. Os do banco entram sozinhos todo dia às 8h30.
            </p>
          ) : (
            <ul className="mt-4 space-y-4">
              {expenseByCategory.map(([name, value]) => (
                <li key={name} className="animate-card-in">
                  <div className="mb-1 flex justify-between gap-3 text-sm">
                    <span className="font-medium text-[var(--text)]">{name}</span>
                    <span className="tabular-nums text-[var(--text-muted)]">
                      {formatBRL(value)}
                      <span className="ml-2 text-xs">
                        {monthSummary.expense > 0 ? `${Math.round((value / monthSummary.expense) * 100)}%` : ""}
                      </span>
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-[var(--column-bg)]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-orange-400 to-orange-600 "
                      style={{ width: `${Math.min(100, (value / maxCategory) * 100)}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="fc-panel">
          <div className="fc-section-title">
            <h2>Próximos 30 dias</h2>
            <Link href={base + "/lancamentos"}>
              Lançar <ChevronRight size={15} />
            </Link>
          </div>
          <div className="my-3 grid gap-2 sm:grid-cols-2">
            <MiniStat label="A receber" value={aReceber} />
            <MiniStat label="A pagar" value={aPagar} />
          </div>
          {saldo !== null && (
            <p className="mb-3 text-sm text-[var(--text-muted)]">
              Com essas entradas e pagamentos, o saldo estimado fica em{" "}
              <strong className="text-[var(--text)]">{formatBRL(saldo + aReceber - aPagar)}</strong>.
            </p>
          )}
          {proximos.length ? (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {proximos.map((card) => (
                <UpcomingRow key={card.id} card={card} />
              ))}
            </ul>
          ) : (
            <p className="fc-hint">Nenhum lançamento agendado.</p>
          )}
        </section>

        {b.links.length > 0 && <BancosConectados b={b} base={base} />}
      </div>
    </details>
  );
}

function MiniStat({ label, value, highlightNegative }: { label: string; value: number; highlightNegative?: boolean }) {
  return (
    <div className="rounded-xl bg-[var(--surface-muted)] p-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">{label}</p>
      <p
        className={`mt-1 text-sm font-bold tabular-nums sm:text-base ${
          highlightNegative && value < 0 ? "text-[var(--negative-value)]" : "text-[var(--text)]"
        }`}
      >
        {formatBRL(value)}
      </p>
    </div>
  );
}

function UpcomingRow({ card }: { card: WalletCard }) {
  const badge = COLUMN_BADGE[card.column];
  const signed = card.column === "income" ? card.amount : -card.amount;
  return (
    <li className="flex items-center gap-3 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-[var(--text)]">{card.title}</p>
        <p className="mt-0.5 flex items-center gap-2 text-xs text-[var(--text-muted)]">
          <span className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ring-1 ${badge.className}`}>
            {badge.label}
          </span>
          {formatDate(dataPrevista(card))}
        </p>
      </div>
      <p className={`shrink-0 text-sm font-bold tabular-nums ${signed < 0 ? "text-[var(--text)]" : "text-[var(--income-tag-text)]"}`}>
        {signed < 0 ? "-" : "+"}
        {formatBRL(Math.abs(signed))}
      </p>
    </li>
  );
}
