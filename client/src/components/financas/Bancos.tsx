import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link } from "wouter";
import { CircleAlert, CreditCard, Landmark, Plus, RefreshCw, Trash2, TrendingUp } from "lucide-react";
import { useWallet } from "@/components/financas/FinancasProvider";
import {
  deleteBankLink,
  loadBankAccounts,
  loadBankInvestments,
  loadBankLinks,
  saveBankLink,
  syncOpenFinance,
  type BankAccount,
  type BankInvestment,
  type BankLink,
} from "@/features/financas/dados";
import { formatBRL, formatDate, VAULTS, type Vault } from "@shared/financas/wallet";

// Open Finance (Meu Pluggy): o cartão da Visão geral com saldos, faturas e o
// botão Atualizar, e a seção dos Ajustes onde o dono cola o Item ID de cada banco.

const RENOVAR_EM_DIAS = 15;
const quando = new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

const ghost =
  "inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-semibold text-[var(--text-muted)] transition-colors hover:bg-[var(--control-bg-hover)] hover:text-[var(--text)] disabled:opacity-50";

function semTabela(erro: unknown): boolean {
  const msg = erro instanceof Error ? erro.message : String(erro ?? "");
  return /frtcash_bank|schema cache|does not exist|vínculos bancários/i.test(msg);
}

function diasAte(iso: string | null): number | null {
  if (!iso) return null;
  return Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000);
}

interface Dados {
  links: BankLink[];
  contas: BankAccount[];
  investimentos: BankInvestment[];
}

function useBancos() {
  const { supabase, reloadCards } = useWallet();
  const [dados, setDados] = useState<Dados>({ links: [], contas: [], investimentos: [] });
  const [carregado, setCarregado] = useState(false);
  const [indisponivel, setIndisponivel] = useState(false);
  const [atualizando, setAtualizando] = useState(false);
  const [aviso, setAviso] = useState<{ tom: "ok" | "erro"; texto: string } | null>(null);

  const carregar = useCallback(async () => {
    if (!supabase) return;
    try {
      const [links, contas, investimentos] = await Promise.all([
        loadBankLinks(supabase),
        loadBankAccounts(supabase),
        loadBankInvestments(supabase),
      ]);
      setDados({ links, contas, investimentos });
      setIndisponivel(false);
    } catch (erro) {
      if (semTabela(erro)) setIndisponivel(true);
      else setAviso({ tom: "erro", texto: erro instanceof Error ? erro.message : "Não foi possível carregar os bancos." });
    } finally {
      setCarregado(true);
    }
  }, [supabase]);

  useEffect(() => {
    void carregar();
  }, [carregar]);

  const atualizar = useCallback(async () => {
    if (!supabase) return;
    setAtualizando(true);
    setAviso(null);
    try {
      const r = await syncOpenFinance(supabase);
      const falhas = r.links.filter((l) => l.erro);
      const novos = r.links.reduce((s, l) => s + l.novos, 0);
      setAviso(
        falhas.length
          ? { tom: "erro", texto: `${falhas.map((l) => `${l.bank_name}: ${l.erro}`).join(" · ")}` }
          : { tom: "ok", texto: novos ? `${novos} ${novos === 1 ? "lançamento novo" : "lançamentos novos"}.` : "Tudo em dia." }
      );
      await Promise.all([carregar(), reloadCards()]);
    } catch (erro) {
      setAviso({ tom: "erro", texto: erro instanceof Error ? erro.message : "Não foi possível atualizar." });
    } finally {
      setAtualizando(false);
    }
  }, [supabase, carregar, reloadCards]);

  return { ...dados, carregado, indisponivel, atualizando, aviso, carregar, atualizar };
}

/* ── Visão geral ───────────────────────────────────────────────────── */
export function BancosConectados() {
  const { vault } = useWallet();
  const b = useBancos();
  if (!b.carregado || b.indisponivel) return null;

  const linksDoCofre = b.links.filter((l) => l.vault === vault);
  if (linksDoCofre.length === 0) {
    return (
      <section className="rounded-2xl border border-dashed border-[var(--border-subtle)] p-5">
        <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">Open Finance</p>
        <p className="mt-1 text-sm text-[var(--text-muted)]">
          Conecte seus bancos para os gastos entrarem sozinhos todo dia.
        </p>
        <Link href="/financas/ajustes#bancos" className={`${ghost} mt-3`}>
          Conectar bancos
        </Link>
      </section>
    );
  }

  const ids = new Set(linksDoCofre.map((l) => l.id));
  const contas = b.contas.filter((c) => ids.has(c.link_id));
  const correntes = contas.filter((c) => c.type !== "CREDIT");
  const cartoes = contas.filter((c) => c.type === "CREDIT");
  const investido = b.investimentos.filter((i) => ids.has(i.link_id)).reduce((s, i) => s + i.balance, 0);
  const emConta = correntes.reduce((s, c) => s + c.balance, 0);
  const faturas = cartoes.reduce((s, c) => s + c.balance, 0);
  const ultima = linksDoCofre
    .map((l) => l.last_sync_at)
    .filter((d): d is string => Boolean(d))
    .sort()
    .at(0);
  const vencendo = linksDoCofre.filter((l) => {
    const d = diasAte(l.consent_expires_at);
    return d !== null && d <= RENOVAR_EM_DIAS;
  });
  const comErro = linksDoCofre.filter((l) => l.last_error);

  return (
    <section className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-bg)] p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            <Landmark className="h-3.5 w-3.5" aria-hidden /> Seus bancos
          </p>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            {ultima ? `Atualizado ${quando.format(new Date(ultima))}` : "Ainda não sincronizado"}
          </p>
        </div>
        <button type="button" onClick={() => void b.atualizar()} disabled={b.atualizando} className={ghost}>
          <RefreshCw className={`h-3.5 w-3.5 ${b.atualizando ? "animate-spin" : ""}`} aria-hidden />
          {b.atualizando ? "Atualizando" : "Atualizar"}
        </button>
      </div>

      {b.aviso && (
        <p
          className={`mt-3 rounded-xl px-3 py-2 text-xs font-medium ${
            b.aviso.tom === "erro"
              ? "bg-[var(--danger-soft)] text-[var(--danger)]"
              : "bg-[var(--income-tag-bg)] text-[var(--income-tag-text)]"
          }`}
          role={b.aviso.tom === "erro" ? "alert" : "status"}
        >
          {b.aviso.texto}
        </p>
      )}
      {vencendo.map((l) => (
        <p key={l.id} className="mt-3 rounded-xl bg-[var(--danger-soft)] px-3 py-2 text-xs font-medium text-[var(--danger)]">
          <CircleAlert className="mr-1 inline h-3.5 w-3.5 align-[-2px]" aria-hidden />
          A autorização do {l.bank_name} vence em {Math.max(0, diasAte(l.consent_expires_at) ?? 0)} dias. Renove no Meu Pluggy.
        </p>
      ))}
      {!b.aviso &&
        comErro.map((l) => (
          <p key={l.id} className="mt-3 rounded-xl bg-[var(--danger-soft)] px-3 py-2 text-xs font-medium text-[var(--danger)]">
            {l.bank_name}: {l.last_error}
          </p>
        ))}

      <div className="mt-4 grid grid-cols-1 gap-2 min-[420px]:grid-cols-3">
        <Total icone={Landmark} rotulo="Em conta" valor={emConta} />
        <Total icone={CreditCard} rotulo="Faturas" valor={faturas} />
        <Total icone={TrendingUp} rotulo="Investido" valor={investido} />
      </div>

      {contas.length > 0 && (
        <ul className="mt-4 divide-y divide-[var(--border-subtle)]">
          {[...correntes, ...cartoes].map((c) => (
            <li key={c.id} className="flex items-center gap-3 py-2.5">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[var(--surface-muted)] text-[var(--text-muted)]">
                {c.type === "CREDIT" ? <CreditCard className="h-4 w-4" aria-hidden /> : <Landmark className="h-4 w-4" aria-hidden />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-[var(--text)]">
                  {c.name}
                  {c.number && <span className="ml-1 font-normal text-[var(--text-muted)]">•••{c.number}</span>}
                </p>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  {c.type === "CREDIT"
                    ? [
                        c.bill_due_date ? `Vence ${formatDate(c.bill_due_date)}` : "Fatura aberta",
                        c.available_credit != null ? `${formatBRL(c.available_credit)} livre` : null,
                      ]
                        .filter(Boolean)
                        .join(" · ")
                    : c.subtype === "SAVINGS_ACCOUNT"
                      ? "Poupança"
                      : "Conta corrente"}
                </p>
              </div>
              <p
                className={`shrink-0 text-sm font-bold tabular-nums ${
                  c.type !== "CREDIT" && c.balance < 0 ? "text-[var(--negative-value)]" : "text-[var(--text)]"
                }`}
              >
                {formatBRL(c.balance)}
              </p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Total({ icone: Icone, rotulo, valor }: { icone: typeof Landmark; rotulo: string; valor: number }) {
  return (
    // Linha no celular estreito; três colunas a partir de 420px.
    <div className="flex min-w-0 items-center justify-between gap-3 rounded-xl bg-[var(--surface-muted)] px-3 py-2.5 min-[420px]:block min-[420px]:p-3">
      <p className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
        <Icone className="h-3 w-3 shrink-0" aria-hidden />
        {rotulo}
      </p>
      <p className="truncate text-sm font-bold tabular-nums text-[var(--text)] min-[420px]:mt-1">{formatBRL(valor)}</p>
    </div>
  );
}

/* ── Ajustes ───────────────────────────────────────────────────────── */
const campo =
  "h-10 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--input-bg)] px-3 text-sm font-semibold text-[var(--text)] outline-none focus:border-teal-400 focus:ring-2 focus:ring-teal-400/30";

export function ConectarBancos() {
  const { supabase, vault } = useWallet();
  const b = useBancos();
  const [banco, setBanco] = useState("");
  const [item, setItem] = useState("");
  const [cofre, setCofre] = useState<Vault>(vault);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  async function adicionar(e: FormEvent) {
    e.preventDefault();
    if (!supabase || !banco.trim() || !item.trim()) return;
    if (!/^[0-9a-f-]{36}$/i.test(item.trim())) {
      setErro("O Item ID tem 36 caracteres, no formato 0a1b2c3d-....");
      return;
    }
    setSalvando(true);
    setErro(null);
    try {
      await saveBankLink(supabase, { item_id: item.trim(), bank_name: banco.trim(), vault: cofre });
      setBanco("");
      setItem("");
      await b.carregar();
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : "Não foi possível salvar.");
    } finally {
      setSalvando(false);
    }
  }

  async function remover(link: BankLink) {
    if (!supabase) return;
    try {
      await deleteBankLink(supabase, link.id);
      await b.carregar();
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : "Não foi possível remover.");
    }
  }

  return (
    <section id="bancos" className="scroll-mt-20 rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-bg)] p-5 shadow-sm">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl cor-forte bg-[#0C2AFE] text-white shadow-[0_6px_16px_-8px_rgba(12,42,254,0.9)]">
          <Landmark className="h-5 w-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">Open Finance</p>
          <h2 className="text-lg font-bold leading-tight text-[var(--text)]">Bancos conectados</h2>
        </div>
      </div>
      <p className="mt-2 text-sm leading-relaxed text-[var(--text-muted)]">
        Conecte os bancos no Meu Pluggy e, no painel da Pluggy, em Aplicações &gt; Demo &gt; Conectar Conta, escolha
        MeuPluggy. Cole aqui o Item ID de cada banco. Os lançamentos entram todo dia às 8h30, e transferência entre suas
        contas, pagamento de fatura e aplicação não contam como gasto.
      </p>

      {b.indisponivel ? (
        <p className="mt-3 rounded-xl border border-dashed border-[var(--border-subtle)] px-3 py-2.5 text-sm text-[var(--text-muted)]">
          Rode a migration 0011_openfinance.sql no SQL Editor do Supabase para liberar esta parte.
        </p>
      ) : (
        <>
          {b.links.length > 0 && (
            <ul className="mt-4 divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)]">
              {b.links.map((l) => {
                const dias = diasAte(l.consent_expires_at);
                return (
                  <li key={l.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                    <Avatar nome={l.bank_name} />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[var(--text)]">
                        {l.bank_name}{" "}
                        <span className="text-xs font-normal text-[var(--text-muted)]">
                          {VAULTS.find((v) => v.id === l.vault)?.label}
                        </span>
                      </p>
                      <p className={`text-xs ${l.last_error ? "text-[var(--danger)]" : "text-[var(--text-muted)]"}`}>
                        {l.last_error
                          ? l.last_error
                          : l.last_sync_at
                            ? `Atualizado ${quando.format(new Date(l.last_sync_at))}`
                            : "Aguardando a primeira atualização"}
                        {dias !== null && ` · autorização vence em ${Math.max(0, dias)} dias`}
                      </p>
                    </div>
                    <button type="button" onClick={() => void remover(l)} className={ghost} aria-label={`Remover ${l.bank_name}`}>
                      <Trash2 className="h-3.5 w-3.5" aria-hidden /> <span className="hidden sm:inline">Remover</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          <form onSubmit={(e) => void adicionar(e)} className="mt-4 grid gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_auto_auto]">
            <label className="sr-only" htmlFor="banco-nome">Banco</label>
            <input id="banco-nome" className={campo} placeholder="Banco (ex.: Nubank)" value={banco} onChange={(e) => setBanco(e.target.value)} maxLength={40} />
            <label className="sr-only" htmlFor="banco-item">Item ID</label>
            <input
              id="banco-item"
              className={`${campo} font-mono`}
              placeholder="Item ID"
              value={item}
              onChange={(e) => setItem(e.target.value)}
              autoComplete="off"
              spellCheck={false}
            />
            <label className="sr-only" htmlFor="banco-cofre">Cofre</label>
            <select id="banco-cofre" className={campo} value={cofre} onChange={(e) => setCofre(e.target.value as Vault)}>
              {VAULTS.map((v) => (
                <option key={v.id} value={v.id}>{v.label}</option>
              ))}
            </select>
            <button
              type="submit"
              disabled={salvando || !banco.trim() || !item.trim()}
              className="h-10 rounded-lg bg-[var(--button-primary-bg)] px-4 text-sm font-bold text-[var(--button-primary-text)] transition-colors hover:bg-[var(--button-primary-hover)] disabled:opacity-50"
            >
              <span className="inline-flex items-center gap-1.5"><Plus className="h-4 w-4" aria-hidden />{salvando ? "Salvando" : "Adicionar"}</span>
            </button>
          </form>
          {erro && <p className="mt-2 text-xs font-medium text-[var(--danger)]" role="alert">{erro}</p>}

          {b.links.length > 0 && (
            <div className="mt-4 flex items-center gap-3">
              <button type="button" onClick={() => void b.atualizar()} disabled={b.atualizando} className={ghost}>
                <RefreshCw className={`h-3.5 w-3.5 ${b.atualizando ? "animate-spin" : ""}`} aria-hidden />
                {b.atualizando ? "Atualizando" : "Atualizar agora"}
              </button>
              {b.aviso && (
                <span className={`text-xs ${b.aviso.tom === "erro" ? "text-[var(--danger)]" : "text-[var(--text-muted)]"}`}>
                  {b.aviso.texto}
                </span>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}

const CORES_BANCO: Record<string, string> = {
  nubank: "#820AD1",
  picpay: "#21C25E",
  c6: "#242424",
  bradesco: "#CC092F",
  inter: "#FF7A00",
  itau: "#EC7000",
};

function Avatar({ nome }: { nome: string }) {
  const chave = nome.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const cor = Object.entries(CORES_BANCO).find(([k]) => chave.includes(k))?.[1] ?? "#0C2AFE";
  return (
    <span
      className="grid h-9 w-9 shrink-0 place-items-center rounded-xl text-xs font-bold text-white ring-1 ring-white/10"
      style={{ background: cor }}
      aria-hidden
    >
      {nome.trim().slice(0, 2).toUpperCase()}
    </span>
  );
}
