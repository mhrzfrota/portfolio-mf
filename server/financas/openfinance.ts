import { createHash, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import type { Database, FrtcSupabaseClient, RespostaOpenFinance } from "../../client/src/features/financas/dados.ts";
import { toExpenseCategory, type CategoryRule } from "../../shared/financas/categorize.ts";
import { capturasTardias, conciliarApplePay, deduplicarRenovacao, janelaRemocoes, manterTipoConfirmado, paraLinhas, type ExistenteOF, type LinhaOpenFinance } from "../../shared/financas/openfinance.ts";
import { criarPluggy, ErroPluggy, type ClientePluggy, type PluggyConta, type PluggyFatura, type PluggyInvestimento, type PluggyTransacao } from "../../shared/financas/pluggy.ts";

export const config = { maxDuration: 60 };

type Pedido = { method?: string; headers: { authorization?: string | string[] } };
type Resposta = { setHeader(k: string, v: string): void; status(n: number): Resposta; json(v: unknown): void };
type Dependencias = {
  env?: NodeJS.ProcessEnv;
  db?: FrtcSupabaseClient;
  auth?: Pick<FrtcSupabaseClient["auth"], "getUser">;
  pluggy?: ClientePluggy;
  agora?: () => Date;
};
type Link = Database["public"]["Tables"]["frtcash_bank_links"]["Row"];
type Resultado = RespostaOpenFinance["links"][number];
type Janela = { de: string; ate: string };
type Extrato = {
  link: Link; status: string; janela: Janela; contas: PluggyConta[]; investimentos: PluggyInvestimento[];
  transacoes: PluggyTransacao[]; faturas: Map<string, PluggyFatura[]>;
};
type Leitura = { extrato: Extrato } | { resultado: Resultado };

class Falha extends Error {
  readonly http: number;
  constructor(mensagem: string, http = 500) { super(mensagem); this.http = http; }
}
function mensagem(erro: unknown) {
  return erro instanceof Falha || erro instanceof ErroPluggy ? erro.message : "Não foi possível sincronizar a conexão.";
}
function exigir(env: NodeJS.ProcessEnv, nome: string): string {
  const valor = env[nome]?.trim();
  if (!valor) throw new Falha("Configure " + nome + ".", 503);
  return valor;
}
function fetchAte(fim: number): typeof fetch {
  return (input, init) => {
    const prazo = AbortSignal.timeout(Math.max(1, fim - Date.now()));
    const anterior = init?.signal ?? (input instanceof Request ? input.signal : null);
    return fetch(input, { ...init, signal: anterior ? AbortSignal.any([anterior, prazo]) : prazo });
  };
}
function dataCivil(agora: Date) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Fortaleza" }).format(agora);
}
function janelaDe(link: Link, ate: string): Janela {
  const inicio = new Date(ate + "T12:00:00Z");
  if (link.last_sync_at) inicio.setUTCDate(inicio.getUTCDate() - 39);
  else { inicio.setUTCDate(1); inicio.setUTCMonth(inicio.getUTCMonth() - 1); }
  return { de: inicio.toISOString().slice(0, 10), ate };
}

type Consulta<T> = PromiseLike<{ data: T[] | null; error: unknown }>;
async function todas<T extends { id: string }>(pagina: (apos: string | null) => Consulta<T>): Promise<T[]> {
  const linhas: T[] = [];
  let cursor: string | null = null;
  for (;;) {
    const { data, error } = await pagina(cursor);
    if (error || !data) throw new Falha("Não foi possível carregar os dados de Finanças.");
    if (!data.length) return linhas;
    const proximo = data[data.length - 1].id;
    if (proximo === cursor) throw new Falha("Leitura incompleta dos dados de Finanças.");
    linhas.push(...data);
    cursor = proximo;
  }
}
async function carregarBase(db: FrtcSupabaseClient, dono: string, inicio: string) {
  const [links, existentes, regras, contasDoBanco] = await Promise.all([
    todas(apos => {
      const q = db.from("frtcash_bank_links").select("*").eq("user_id", dono).eq("sync_started_at", inicio).order("id").limit(500);
      return apos ? q.gt("id", apos) : q;
    }),
    todas(apos => {
      const q = db.from("frtcash_cards")
        .select("id,user_id,source,fitid,bank_account_id,card_label,merchant_key,occurred_at,amount,created_at,updated_at,column_id,vault,kind,owner_edited_at")
        .eq("user_id", dono).in("source", ["apple_pay", "openfinance"]).order("id").limit(500);
      return apos ? q.gt("id", apos) : q;
    }),
    todas(apos => {
      const q = db.from("frtcash_category_rules").select("id,keyword,category").eq("user_id", dono).order("id").limit(500);
      return apos ? q.gt("id", apos) : q;
    }),
    todas(apos => {
      const q = db.from("frtcash_bank_accounts").select("id,link_id").eq("user_id", dono).order("id").limit(500);
      return apos ? q.gt("id", apos) : q;
    }),
  ]);
  return {
    links, existentes, contasDoBanco,
    regras: regras.map(r => ({ keyword: r.keyword, category: toExpenseCategory(r.category) })),
  };
}

async function estado(db: FrtcSupabaseClient, link: Link, inicio: string, campos: {
  status?: string; consent_expires_at?: string | null; last_error?: string | null;
}) {
  const { data, error } = await db.from("frtcash_bank_links").update(campos)
    .eq("id", link.id).eq("user_id", link.user_id).eq("item_id", link.item_id)
    .eq("vault", link.vault).eq("sync_started_at", inicio).select("id").maybeSingle();
  if (error || !data) throw new Falha("Não foi possível atualizar o estado da conexão.");
}
async function registrarFalha(db: FrtcSupabaseClient, link: Link, inicio: string, status: string, causa: unknown): Promise<Resultado> {
  let erro = mensagem(causa);
  try { await estado(db, link, inicio, { last_error: erro }); }
  catch { erro += " Falha ao salvar o estado da conexão."; }
  return { bank_name: link.bank_name, status, novos: 0, atualizados: 0, removidos: 0, erro };
}

async function lerLink(db: FrtcSupabaseClient, pluggy: ClientePluggy, link: Link, inicio: string, janela: Janela): Promise<Leitura> {
  const ate = janela.ate;
  let status = link.status ?? "DESCONHECIDO";
  try {
    const item = await pluggy.item(link.item_id);
    status = item.status && /^[A-Z_]{1,40}$/.test(item.status) ? item.status : "DESCONHECIDO";
    await estado(db, link, inicio, { status, consent_expires_at: item.consentExpiresAt ?? null });
    if (item.error || status !== "UPDATED" || (item.executionStatus && item.executionStatus !== "SUCCESS")) {
      throw new Falha("A coleta do banco está incompleta. Confira a conexão e o consentimento no Meu Pluggy.");
    }
    // Autorização vencida pode voltar UPDATED com listas vazias: não grava nada, para não apagar contas e saldos.
    if (item.consentExpiresAt && Date.parse(item.consentExpiresAt) <= Date.now()) {
      throw new Falha("A autorização deste banco venceu. Renove no Meu Pluggy.");
    }
    const [contas, investimentos] = await Promise.all([pluggy.contas(link.item_id), pluggy.investimentos(link.item_id)]);
    if (!contas.length) throw new Falha("A Pluggy não devolveu nenhuma conta deste banco. Confira a conexão no Meu Pluggy.");
    const leituras = await Promise.all(contas.map(async conta => {
      const [transacoes, faturas] = await Promise.all([
        pluggy.transacoes(conta.id, janela.de, ate),
        conta.type === "CREDIT" ? pluggy.faturas(conta.id) : Promise.resolve([]),
      ]);
      if (transacoes.some(tx => tx.accountId !== conta.id)) throw new Falha("A transação veio associada a outra conta.");
      return { conta, transacoes, faturas };
    }));
    return { extrato: { link, status, janela, contas, investimentos,
      transacoes: leituras.flatMap(l => l.transacoes), faturas: new Map(leituras.map(l => [l.conta.id, l.faturas])) } };
  } catch (erro) {
    return { resultado: await registrarFalha(db, link, inicio, status, erro) };
  }
}

// Datas de vencimento e de fechamento são dias de calendário informados pelo banco.
function diaBancario(data?: string | null): string | null {
  return data?.match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? null;
}
function contaParaBanco(conta: PluggyConta, faturas: PluggyFatura[], hoje: string) {
  const credito = conta.creditData;
  const vencimentoConta = diaBancario(credito?.balanceDueDate);
  const ordenadas = faturas.filter(f => diaBancario(f.dueDate)).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const fatura = vencimentoConta ? ordenadas.find(f => diaBancario(f.dueDate) === vencimentoConta)
    : ordenadas.find(f => f.dueDate.slice(0, 10) >= hoje) ?? ordenadas.at(-1);
  return {
    id: conta.id, type: conta.type, subtype: conta.subtype ?? null, name: conta.marketingName?.trim() || conta.name,
    number: conta.number?.replace(/\D/g, "").slice(-4) || null, balance: conta.balance,
    credit_limit: credito?.creditLimit ?? null, available_credit: credito?.availableCreditLimit ?? null,
    bill_due_date: diaBancario(fatura?.dueDate) ?? vencimentoConta,
    bill_close_date: diaBancario(fatura?.closeDate) ?? diaBancario(credito?.balanceCloseDate),
  };
}

type Pacote = { extrato: Extrato; linhas: LinhaOpenFinance[] };
async function aplicar(
  db: FrtcSupabaseClient, inicio: string, leituras: Leitura[], existentes: ExistenteOF[], regras: CategoryRule[], contasDoBanco: { id: string; link_id: string }[]
): Promise<Resultado[]> {
  const extratos = leituras.flatMap(l => "extrato" in l ? [l.extrato] : []);
  const resultados = new Map<string, Resultado>();
  const contas = extratos.flatMap(e => e.contas);
  const transacoes = extratos.flatMap(e => e.transacoes);
  const pacotes: Pacote[] = [];
  for (const extrato of extratos) {
    try {
      const linhas = manterTipoConfirmado(paraLinhas(extrato.transacoes, contas, extrato.link, regras, transacoes), existentes);
      pacotes.push({ extrato, linhas });
    } catch (erro) {
      resultados.set(extrato.link.id, await registrarFalha(db, extrato.link, inicio, extrato.status, erro));
    }
  }

  // A mesma captura ou compra antiga só pode ser usada uma vez, mesmo entre bancos.
  const todasLinhas = pacotes.flatMap(p => p.linhas);
  const recebidos = new Set(todasLinhas.map(l => l.fitid));
  const conhecidos = new Set(existentes.map(e => e.fitid));
  const novas = todasLinhas.filter(l => !conhecidos.has(l.fitid));
  const candidatos = existentes.filter(e => !e.fitid || !recebidos.has(e.fitid));
  // Conta conhecida: a que veio agora de um vínculo lido com sucesso, ou a guardada de um
  // vínculo que não foi lido nesta rodada (falhou). Conta que sumiu de um vínculo lido é órfã.
  const lidos = new Set(pacotes.map(p => p.extrato.link.id));
  const op = { contasConhecidas: new Set([
    ...pacotes.flatMap(p => p.extrato.contas.map(c => c.id)),
    ...contasDoBanco.filter(c => !lidos.has(c.link_id)).map(c => c.id),
  ]) };
  const apple = conciliarApplePay(novas, candidatos, op);
  const renovacao = deduplicarRenovacao(apple.inserir, candidatos, op);
  const tardias = capturasTardias(todasLinhas.filter(l => conhecidos.has(l.fitid)), existentes);
  const matches = [...apple.atualizar, ...renovacao.atualizar, ...tardias.atualizar];
  const removerTardias = new Set(tardias.remover);
  const origem = new Map(existentes.map(e => [e.id, e]));
  const conciliados = new Map(matches.map(m => [m.fitid, m.id]));
  const reservados = new Set(matches.map(m => m.id));

  for (const { extrato, linhas } of pacotes) {
    const { link, status, janela } = extrato;
    try {
      const cards = linhas.map(l => {
        const { tipoConta: _tipo, ...registro } = l;
        const id = conciliados.get(l.fitid);
        return id ? { ...registro, match_id: id, prior_fitid: origem.get(id)?.fitid ?? null } : registro;
      });
      const contasDoVinculo = new Set(extrato.contas.map(c => c.id));
      const remocoes = [
        ...extrato.contas.flatMap(c => janelaRemocoes(existentes, recebidos, c.id, janela.de, janela.ate)),
        ...existentes.filter(e => removerTardias.has(e.id) && e.bank_account_id && contasDoVinculo.has(e.bank_account_id)).map(e => e.id),
      ].filter(id => !reservados.has(id));
      const investimentos = extrato.investimentos.filter(i => ["ACTIVE", "ATIVO"].includes((i.status ?? "ACTIVE").toUpperCase()))
        .map(i => ({ id: i.id, name: i.name, type: i.type, balance: i.balance ?? i.amount ?? null }));
      const { data, error } = await db.rpc("frtcash_apply_bank_sync", {
        p_user_id: link.user_id, p_link_id: link.id, p_started_at: inicio, p_item_id: link.item_id, p_vault: link.vault,
        p_de: janela.de, p_ate: janela.ate, p_removals: remocoes, p_cards: cards, p_investments: investimentos,
        p_accounts: extrato.contas.map(c => contaParaBanco(c, extrato.faturas.get(c.id) ?? [], janela.ate)),
      });
      if (error || !data) throw new Falha("Não foi possível gravar os dados desta conexão.");
      resultados.set(link.id, { bank_name: link.bank_name, status, novos: data.novos, atualizados: data.atualizados, removidos: data.removidos });
    } catch (erro) {
      resultados.set(link.id, await registrarFalha(db, link, inicio, status, erro));
    }
  }
  return leituras.map(l => "resultado" in l ? l.resultado : resultados.get(l.extrato.link.id)!);
}

async function sincronizar(db: FrtcSupabaseClient, pluggy: ClientePluggy, dono: string, ate: string) {
  const { data: inicio, error } = await db.rpc("frtcash_claim_bank_sync", { p_user_id: dono });
  if (error) throw new Falha("Não foi possível iniciar a sincronização.");
  if (!inicio) throw new Falha("Já existe uma sincronização em andamento.", 409);
  try {
    const base = await carregarBase(db, dono, inicio);
    // Todos os bancos da rodada leem a mesma janela: um banco novo começa no dia 1 do mês
    // passado, e o PIX que saiu de outro banco nesse começo precisa estar na rodada para
    // achar o par (senão a entrada vira renda falsa).
    const de = base.links.map(link => janelaDe(link, ate).de).sort()[0] ?? ate;
    const leituras = await Promise.all(base.links.map(link => lerLink(db, pluggy, link, inicio, { de, ate })));
    return await aplicar(db, inicio, leituras, base.existentes, base.regras, base.contasDoBanco);
  } finally {
    const { error } = await db.from("frtcash_bank_links").update({ sync_started_at: null })
      .eq("user_id", dono).eq("sync_started_at", inicio);
    if (error) throw new Falha("Não foi possível liberar a sincronização. Tente novamente em cinco minutos.");
  }
}

export async function executarOpenFinance(req: Pedido, res: Resposta, deps: Dependencias = {}) {
  const agora = deps.agora ?? (() => new Date());
  const env = deps.env ?? process.env;
  const comeco = Date.now();
  res.setHeader("Cache-Control", "no-store");
  try {
    if (req.method !== "GET" && req.method !== "POST") {
      res.setHeader("Allow", "GET, POST");
      throw new Falha("Use GET para o cron ou POST para atualizar.", 405);
    }
    const cabecalho = req.headers.authorization;
    const token = typeof cabecalho === "string" ? /^Bearer[ \t]+([^\s,]+)$/i.exec(cabecalho)?.[1] : null;
    if (!token) throw new Falha("Autorização ausente.", 401);
    if (req.method === "GET") {
      const hash = (s: string) => createHash("sha256").update(s).digest();
      if (!timingSafeEqual(hash(token), hash(exigir(env, "CRON_SECRET")))) throw new Falha("Autorização inválida.", 401);
    }
    const dono = exigir(env, "FINANCAS_DONO_ID");
    const url = exigir(env, "VITE_SUPABASE_URL");
    const opcoes = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { fetch: fetchAte(comeco + 57_000) } };
    if (req.method === "POST") {
      const chave = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() || exigir(env, "VITE_SUPABASE_ANON_KEY");
      const auth = deps.auth ?? createClient(url, chave, opcoes).auth;
      const { data, error } = await auth.getUser(token);
      if (error || !data.user) throw new Falha("Sessão inválida.", 401);
      if (data.user.id !== dono) throw new Falha("Acesso restrito ao dono.", 403);
    }
    const clientId = exigir(env, "PLUGGY_CLIENT_ID"), clientSecret = exigir(env, "PLUGGY_CLIENT_SECRET");
    const db = deps.db ?? createClient<Database>(url, exigir(env, "SUPABASE_SERVICE_ROLE_KEY"), opcoes);
    const pluggy = deps.pluggy ?? criarPluggy({ clientId, clientSecret, fetch: fetchAte(comeco + 43_000) });
    const links = await sincronizar(db, pluggy, dono, dataCivil(agora()));
    return res.status(200).json({ ok: links.every(link => !link.erro), links, terminou_em: agora().toISOString() });
  } catch (erro) {
    return res.status(erro instanceof Falha ? erro.http : 500)
      .json({ ok: false, erro: mensagem(erro), links: [], terminou_em: agora().toISOString() });
  }
}

export default executarOpenFinance;
