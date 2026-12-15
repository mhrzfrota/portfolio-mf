import { normalizeText, suggestCategory, suggestIncomeSource, type CategoryRule } from "./categorize.ts";
import type { ColumnId, ExpenseCategory, IncomeSource, TransactionKind, Vault } from "./wallet.ts";
import type { PluggyConta, PluggyTransacao } from "./pluggy.ts";

// Open Finance (Meu Pluggy) → lançamentos do FRTCASH. Tudo aqui é puro: o
// servidor busca na Pluggy, chama estas funções e grava pelo RPC.
//
// O que NÃO é gasto nem renda fica marcado em `kind` e sai dos totais:
// transferência entre contas do dono, pagamento de fatura, aplicação e resgate
// (viram "guardado") e estorno de cartão (abate do gasto).

export type LinkOF = { id: string; user_id: string; vault: Vault; bank_name: string };

export type LinhaOpenFinance = {
  id: string;
  user_id: string;
  fitid: string;
  source: "openfinance";
  kind: TransactionKind;
  column_id: ColumnId;
  title: string;
  amount: number;
  occurred_at: string;
  category: ExpenseCategory | null;
  income_source: IncomeSource | null;
  vault: Vault;
  pending: boolean;
  bank_account_id: string;
  card_label: string;
  merchant_key: string | null;
  /** Só para a conciliação; o servidor tira antes de gravar. */
  tipoConta: "BANK" | "CREDIT";
};

/** Card que já está no banco, com as colunas que a conciliação precisa. */
export type ExistenteOF = {
  id: string;
  source: string;
  fitid: string | null;
  bank_account_id: string | null;
  card_label: string | null;
  merchant_key: string | null;
  occurred_at: string;
  amount: number;
  created_at: string;
  updated_at: string;
  column_id: string;
  kind?: string | null;
  vault?: string | null;
  /** Preenchido por trigger quando o dono edita o card pela tela. */
  owner_edited_at?: string | null;
};

export type Vinculo = { id: string; fitid: string };

const FUSO = "America/Fortaleza";
const dia = new Intl.DateTimeFormat("sv-SE", { timeZone: FUSO });

/** Data civil em Fortaleza. "2026-11-29" fica como está; instante ISO é convertido. */
export function dataFortaleza(valor: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(valor)) return valor;
  const instante = new Date(valor);
  if (Number.isNaN(instante.getTime())) throw new Error("Data inválida na transação.");
  return dia.format(instante);
}

/** Mesma chave do `frtcash_capture_payment`: minúsculas, sem acento, sem pontuação nem números soltos. */
export function chaveLoja(titulo: string): string | null {
  const chave = normalizeText(titulo)
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\b[0-9]+\b/g, " ")
    .replace(/ +/g, " ")
    .trim();
  return chave || null;
}

function diasEntre(a: string, b: string): number {
  return Math.abs(Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / 86_400_000;
}

const centavos = (valor: number) => Math.round(Math.abs(valor) * 100) / 100;
const so = (valor: string | null | undefined) => (valor ?? "").replace(/\D/g, "");

function texto(tx: PluggyTransacao): string {
  return normalizeText([tx.description, tx.descriptionRaw ?? ""].join(" "));
}

// Siglas curtas (cdb, lca...) só valem como palavra inteira: "Supermercado Alcântara" não é LCA.
const contem = (alvo: string, termos: string[]) =>
  termos.some((termo) => (termo.length <= 4 ? new RegExp(`(^|[^a-z0-9])${termo}([^a-z0-9]|$)`).test(alvo) : alvo.includes(termo)));

const PAGAMENTO_FATURA = [
  "pagamento de fatura", "pagamento fatura", "pgto fatura", "pag fatura", "pag fat", "fatura cartao",
  "pagamento cartao", "pagto cartao", "nu pagamento", "c6 fatura", "bradesco cartoes", "picpay card", "fatura do cartao",
];
const PAGAMENTO_NO_CARTAO = ["pagamento", "pgto", "pagto", "pag fatura", "pagamento recebido"];
const INVESTIMENTO = [
  "aplicacao", "resgate", "cdb", "rdb", "lci", "lca", "tesouro", "caixinha", "cofrinho", "porquinho",
  "guardado", "guardar", "invest", "poupanca", "rendimento",
];
const MESMA_TITULARIDADE = ["mesma titularidade", "entre contas", "transferencia entre contas", "transf entre contas"];
const SALARIO = ["salario", "folha", "remuneracao", "pro labore", "prolabore", "proventos"];

const operacao = (tx: PluggyTransacao) => normalizeText(tx.operationType ?? "").replace(/[^a-z]+/g, " ");
const ehOperacaoFatura = (tx: PluggyTransacao) => /fatura|card payment|credit card/.test(operacao(tx));

const ehPix = (tx: PluggyTransacao, t: string) =>
  contem(t, ["pix", "ted", "transferencia", "transf"]) || /pix|ted|transf/i.test(tx.operationType ?? "");

/** Documento do dono: o `taxNumber` das contas (o Meu Pluggy só conecta contas do mesmo titular). */
function documentosDoDono(contas: PluggyConta[]): Set<string> {
  return new Set(contas.map((c) => so(c.taxNumber)).filter((d) => d.length >= 11));
}

export type Contexto = {
  contas: PluggyConta[];
  /** Transações de todas as contas do dono nesta sincronização (para achar o par de uma transferência). */
  todas: PluggyTransacao[];
  regras: CategoryRule[];
  /** Ids das pontas de PIX/TED pareadas entre contas do dono (ver `paresDeTransferencia`). */
  pares?: Set<string>;
};

function contraparteDe(tx: PluggyTransacao): string {
  const doc = tx.type === "DEBIT" ? tx.paymentData?.receiver?.documentNumber?.value : tx.paymentData?.payer?.documentNumber?.value;
  return so(doc);
}

/**
 * Pareia, um para um, PIX/TED de mesmo valor que sai de uma conta do dono e entra
 * em outra em até 2 dias. Quem tem documento de terceiro na contraparte fica de fora.
 */
export function paresDeTransferencia(todas: PluggyTransacao[], contas: PluggyConta[]): Set<string> {
  const bancos = new Set(contas.filter((c) => c.type === "BANK").map((c) => c.id));
  const donos = documentosDoDono(contas);
  const elegivel = (tx: PluggyTransacao) => {
    if (!bancos.has(tx.accountId) || !ehPix(tx, texto(tx))) return false;
    const doc = contraparteDe(tx);
    return !doc || donos.has(doc);
  };
  const saidas = todas.filter((tx) => tx.type === "DEBIT" && elegivel(tx));
  const entradas = todas.filter((tx) => tx.type === "CREDIT" && elegivel(tx));
  const pares = new Set<string>();
  for (const saida of saidas.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))) {
    const par = entradas
      .filter((e) => !pares.has(e.id) && e.accountId !== saida.accountId && centavos(e.amount) === centavos(saida.amount)
        && diasEntre(dataFortaleza(e.date), dataFortaleza(saida.date)) <= 2)
      .sort((a, b) => diasEntre(dataFortaleza(a.date), dataFortaleza(saida.date)) - diasEntre(dataFortaleza(b.date), dataFortaleza(saida.date)) || a.id.localeCompare(b.id))[0];
    if (par) {
      pares.add(saida.id);
      pares.add(par.id);
    }
  }
  return pares;
}

export function classificar(
  tx: PluggyTransacao,
  conta: PluggyConta,
  ctx: Contexto
): { kind: TransactionKind; column: ColumnId; category: ExpenseCategory | null; incomeSource: IncomeSource | null } {
  const t = texto(tx);
  const valor = centavos(tx.amount);
  const saida = tx.type === "DEBIT";
  const cartao = conta.type === "CREDIT";
  const categoriaPluggy = normalizeText(tx.category ?? "");
  const base = (kind: TransactionKind) => ({ kind, column: (saida ? "expense" : "income") as ColumnId, category: null, incomeSource: null });

  // 1. Transferência para mim mesmo.
  const donos = documentosDoDono(ctx.contas);
  const pagador = so(tx.paymentData?.payer?.documentNumber?.value);
  const recebedor = so(tx.paymentData?.receiver?.documentNumber?.value);
  const contraparte = saida ? recebedor : pagador;
  const terceiro = Boolean(contraparte) && !donos.has(contraparte);
  const pareado = (ctx.pares ?? paresDeTransferencia(ctx.todas, ctx.contas)).has(tx.id);
  if (!cartao) {
    const deContaPropria = (pagador && recebedor && pagador === recebedor) || (contraparte && donos.has(contraparte));
    // Entrada de uma conta própria que NÃO está conectada (no caso do dono, o C6 que
    // recebe os trabalhos de dev) é dinheiro novo neste conjunto de contas: conta como
    // renda de trabalho. Pareada com uma saída de conta conectada, é transferência.
    if (deContaPropria && !saida && !pareado) {
      return { kind: "normal", column: "income", category: null, incomeSource: "Freelancer" };
    }
    if (deContaPropria) return base("transfer");
    if (!terceiro && contem(t, MESMA_TITULARIDADE) || categoriaPluggy.includes("mesma pessoa") || categoriaPluggy.includes("same person")) {
      return base("transfer");
    }
  }

  // 2. Pagamento de fatura (dos dois lados).
  if (cartao && !saida && (ehOperacaoFatura(tx) || contem(t, PAGAMENTO_NO_CARTAO))) return base("card_payment");
  // A fatura pode ser paga por boleto com o CNPJ do emissor: a evidência de fatura vale mesmo com documento de terceiro.
  if (!cartao && saida) {
    if (ehOperacaoFatura(tx) || contem(t, PAGAMENTO_FATURA) || categoriaPluggy.includes("credit card payment") || categoriaPluggy.includes("pagamento de cartao")) {
      return base("card_payment");
    }
    const casaComCartao = ctx.todas.some((outra) => {
      const dela = ctx.contas.find((c) => c.id === outra.accountId);
      return dela?.type === "CREDIT" && outra.type === "CREDIT" && centavos(outra.amount) === valor
        && (ehOperacaoFatura(outra) || contem(texto(outra), PAGAMENTO_NO_CARTAO))
        && diasEntre(dataFortaleza(outra.date), dataFortaleza(tx.date)) <= 3;
    });
    if (casaComCartao) return base("card_payment");
  }

  // 3. Investimento: aplicação (saída) vira guardado, resgate (entrada) sai do guardado.
  if (!cartao && !terceiro && (contem(t, INVESTIMENTO) || categoriaPluggy.startsWith("invest"))) {
    // "rendimento" numa entrada é renda de investimento, não resgate.
    if (!saida && contem(t, ["rendimento", "juros", "dividendo"]) && !contem(t, ["resgate"])) {
      return { kind: "normal", column: "income", category: null, incomeSource: "Investimentos" };
    }
    return base("investment");
  }

  // Par de transferência entre contas do dono sem documento (pareado um para um).
  if (!cartao && (ctx.pares ?? paresDeTransferencia(ctx.todas, ctx.contas)).has(tx.id)) return base("transfer");

  // 4. Estorno no cartão.
  if (cartao && !saida) return { kind: "refund", column: "income", category: null, incomeSource: null };

  // 5. Gasto ou renda de verdade.
  if (saida) {
    const titulo = [tx.merchant?.name, tx.paymentData?.receiver?.name].filter(Boolean).join(" ") || tx.description;
    // A dica da Pluggy não vale para PIX/TED: num pagamento a uma pessoa ela chuta (um PIX de R$ 2.100 virava Assinaturas).
    const dica = ehPix(tx, t) ? null : categoriaDaPluggy(categoriaPluggy);
    const category = suggestCategory(`${titulo} ${tx.description} ${tx.descriptionRaw ?? ""}`, ctx.regras) ?? dica ?? "Outros";
    return { kind: "normal", column: "expense", category, incomeSource: null };
  }
  const salario = contem(t, SALARIO) || categoriaPluggy.includes("salar");
  // Pagamento vindo da empresa do próprio dono (MEI com o nome dele) é renda de trabalho.
  const daMinhaEmpresa = mesmoNome(tx.paymentData?.payer?.name, conta.owner);
  return {
    kind: "normal",
    column: "income",
    category: null,
    incomeSource: salario ? "Salário" : daMinhaEmpresa ? "Freelancer" : suggestIncomeSource(tx.description),
  };
}

/** O nome do pagador contém todas as palavras do nome do titular ("66.755.916 Fulano de Tal" e "FULANO DE TAL"). */
function mesmoNome(pagador: string | null | undefined, titular: string | null | undefined): boolean {
  if (!pagador || !titular) return false;
  const palavras = (v: string) => normalizeText(v).replace(/[^a-z ]+/g, " ").split(" ").filter((p) => p.length >= 3);
  const doPagador = new Set(palavras(pagador));
  const doTitular = palavras(titular);
  return doTitular.length >= 2 && doTitular.every((p) => doPagador.has(p));
}

const MAPA_PLUGGY: [string[], ExpenseCategory][] = [
  [["eletricidade", "electricity"], "Luz"],
  [["agua", "water"], "Água"],
  [["gas"], "Gás"],
  [["posto", "gasolina", "gas station", "fuel"], "Gasolina"],
  [["aluguel", "rent", "habitacao", "housing"], "Moradia"],
  [["comida", "food", "supermercado", "groceries", "restaurante", "eating out", "delivery"], "Alimentação"],
  [["transporte", "transport", "taxi", "uber"], "Transporte"],
  [["saude", "health", "farmacia", "pharmacy", "dentista"], "Saúde"],
  [["lazer", "leisure", "entretenimento"], "Lazer"],
  [["servicos digitais", "digital services", "streaming", "telecom", "assinatura"], "Assinaturas"],
];

function categoriaDaPluggy(categoria: string): ExpenseCategory | null {
  if (!categoria) return null;
  for (const [termos, destino] of MAPA_PLUGGY) if (contem(categoria, termos)) return destino;
  return null;
}

// Descrições que não dizem nada sozinhas ("PIX enviado"): o título ganha o nome da outra ponta.
const GENERICA = /^(pix|ted|doc|transf\w*|transfer[eê]ncia)( (enviad[oa]|recebid[oa]|realizad[oa]))?$/i;

function nomeProprio(nome: string): string {
  // Bancos mandam o nome em caixa alta: "FULANO DE TAL" vira "Fulano de Tal".
  if (nome !== nome.toUpperCase()) return nome;
  return nome.toLowerCase().replace(/(^|\s)(\p{L})/gu, (m, esp: string, l: string) => esp + l.toUpperCase())
    .replace(/\s(D[aeo]s?|E)\s/g, (m) => m.toLowerCase());
}

/**
 * Bancos que mandam o extrato cru (Bradesco): "COMPRA CARTAO VISA - EASY PARK - DOCTO: 500113"
 * vira "Easy Park", "PIX RECEBIDO - REM: FULANO 01/11 - DOCTO: 1" vira "Pix · Fulano" e as
 * cobranças do limite ganham um nome legível. Descrição que não segue esses formatos volta igual.
 */
export function limparDescricaoBanco(descricao: string): string {
  let d = descricao.replace(/\s+/g, " ").trim().replace(/\s*-?\s*DOCTO:?\s*\S+$/i, "").trim();
  const compra = d.match(/^COMPRA (?:CARTAO|CART|CRT)(?: (?:VISA|ELO|MASTER\w*|DEB\w*|CRED\w*))*\s*-\s*(.+)$/i);
  if (compra) return nomeProprio(compra[1].trim());
  const pix = d.match(/^PIX (RECEBIDO|ENVIADO|TRANSF\w*)\s*-\s*(?:REM|DEST|PARA|DE)?:?\s*(.+?)(?:\s+\d{2}\/\d{2})?$/i);
  if (pix) return `Pix · ${nomeProprio(pix[2].trim())}`;
  if (/^ENCARGOS? LIMITE/i.test(d)) return "Juros do limite da conta";
  if (/^IOF S\/ UTILIZACAO LIMITE/i.test(d)) return "IOF do limite da conta";
  return d;
}

function tituloDe(tx: PluggyTransacao): string {
  let descricao = limparDescricaoBanco(tx.description || tx.descriptionRaw || "");
  // Sem nome da outra ponta, a descrição bruta do banco às vezes traz o que a curta não traz.
  const bruta = (tx.descriptionRaw ?? "").replace(/\s+/g, " ").trim();
  if (GENERICA.test(normalizeText(descricao)) && bruta && !GENERICA.test(normalizeText(bruta)) && normalizeText(bruta) !== normalizeText(descricao)) {
    descricao = bruta;
  }
  const outraPonta = (tx.type === "DEBIT" ? tx.paymentData?.receiver?.name : tx.paymentData?.payer?.name)?.replace(/\s+/g, " ").trim();
  const comNome = outraPonta && (!descricao || GENERICA.test(normalizeText(descricao)))
    ? `${descricao ? descricao.split(" ")[0].toUpperCase() === "PIX" ? "Pix" : descricao : "Pix"} · ${nomeProprio(outraPonta)}`
    : null;
  const bruto = (tx.merchant?.name || comNome || descricao || "Lançamento do banco").replace(/\s+/g, " ").trim();
  const meta = tx.creditCardMetadata;
  const parcela = meta?.installmentNumber && meta.totalInstallments && meta.totalInstallments > 1
    ? ` (${meta.installmentNumber}/${meta.totalInstallments})`
    : "";
  return (bruto.slice(0, 120 - parcela.length) + parcela).trim();
}

export function paraLinhas(
  transacoes: PluggyTransacao[],
  contas: PluggyConta[],
  link: LinkOF,
  regras: CategoryRule[],
  todas: PluggyTransacao[] = transacoes
): LinhaOpenFinance[] {
  const ctx: Contexto = { contas, todas, regras, pares: paresDeTransferencia(todas, contas) };
  const porId = new Map(contas.map((c) => [c.id, c]));
  return transacoes.map((tx) => {
    const conta = porId.get(tx.accountId);
    if (!conta) throw new Error("Transação de uma conta desconhecida.");
    const c = classificar(tx, conta, ctx);
    const title = tituloDe(tx);
    const valor = centavos(tx.amountInAccountCurrency ?? tx.amount);
    if (!(valor > 0)) return null;
    const quando = conta.type === "CREDIT" && tx.creditCardMetadata?.purchaseDate && !tx.creditCardMetadata.installmentNumber
      ? tx.creditCardMetadata.purchaseDate
      : tx.date;
    return {
      id: `of-${tx.id}`,
      user_id: link.user_id,
      fitid: `of:${tx.id}`,
      source: "openfinance" as const,
      kind: c.kind,
      column_id: c.column,
      title,
      amount: valor,
      occurred_at: dataFortaleza(quando),
      category: c.column === "expense" ? c.category ?? "Outros" : null,
      income_source: c.column === "income" ? c.incomeSource ?? "Outros" : null,
      vault: link.vault,
      pending: tx.status === "PENDING",
      bank_account_id: conta.id,
      card_label: (conta.marketingName?.trim() || conta.name).slice(0, 120),
      merchant_key: chaveLoja(title.replace(/\s\(\d+\/\d+\)$/, "")),
      tipoConta: conta.type,
    };
  }).filter((linha): linha is LinhaOpenFinance => linha !== null);
}

/** Palavras de 4+ letras em comum entre duas chaves de loja (o nome no Apple Pay e no banco costuma variar). */
function parecidas(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  const pa = new Set(a.split(" ").filter((p) => p.length >= 4));
  return b.split(" ").some((p) => p.length >= 4 && pa.has(p));
}

export type OpcoesConciliacao = {
  /** Ids de conta que ainda existem (no banco ou nesta sincronização). Card de conta fora daqui é de um vínculo renovado. */
  contasConhecidas: Set<string>;
};

const orfao = (e: ExistenteOF, op: OpcoesConciliacao) => e.bank_account_id != null && !op.contasConhecidas.has(e.bank_account_id);

/**
 * Compra que já entrou pelo Apple Pay e agora chega pelo banco: em vez de duplicar,
 * o card do Apple Pay ganha o fitid (fica com o título e a categoria que o dono vê).
 * Mesmo cofre, mesmo valor, até 1 dia de distância, cada card usado uma vez. Entre
 * candidatos, o de loja parecida vem antes, depois o mais próximo na data.
 * Também vale para a captura já conciliada antes de uma renovação (fitid de conta que sumiu).
 */
export function conciliarApplePay(
  linhas: LinhaOpenFinance[],
  existentes: ExistenteOF[],
  op: OpcoesConciliacao
): { inserir: LinhaOpenFinance[]; atualizar: Vinculo[] } {
  const capturas = existentes.filter((e) => e.source === "apple_pay" && e.column_id === "expense");
  // Livre para esta linha: captura sem fitid, ou já conciliada com um fitid que sumiu
  // (o banco recriou a transação na mesma conta, ou a conta é de um vínculo renovado).
  const livre = (e: ExistenteOF, linha: LinhaOpenFinance) =>
    !e.fitid || (e.fitid.startsWith("of:") && (orfao(e, op) || e.bank_account_id === linha.bank_account_id));
  const elegiveis = linhas.filter((l) => l.tipoConta === "CREDIT" && l.column_id === "expense" && l.kind === "normal");
  const casa = (e: ExistenteOF, linha: LinhaOpenFinance) =>
    livre(e, linha) && (e.vault ?? "personal") === linha.vault && centavos(e.amount) === linha.amount
    && diasEntre(e.occurred_at, linha.occurred_at) <= 1;
  const usados = new Set<string>();
  const ligadas = new Map<string, string>(); // fitid da linha → id da captura
  // 1ª passada no lote inteiro: só pares de loja parecida, para a farmácia não tomar a captura da padaria.
  // 2ª passada: o que sobrou, pelo mais próximo na data.
  for (const exigirLoja of [true, false]) {
    for (const linha of elegiveis) {
      if (ligadas.has(linha.fitid)) continue;
      const candidato = capturas
        .filter((e) => !usados.has(e.id) && casa(e, linha) && (!exigirLoja || parecidas(e.merchant_key, linha.merchant_key)))
        .sort((a, b) => diasEntre(a.occurred_at, linha.occurred_at) - diasEntre(b.occurred_at, linha.occurred_at) || a.id.localeCompare(b.id))[0];
      if (candidato) {
        usados.add(candidato.id);
        ligadas.set(linha.fitid, candidato.id);
      }
    }
  }
  return {
    inserir: linhas.filter((l) => !ligadas.has(l.fitid)),
    atualizar: linhas.flatMap((l) => (ligadas.has(l.fitid) ? [{ id: ligadas.get(l.fitid)!, fitid: l.fitid }] : [])),
  };
}

/**
 * Captura do iPhone que chegou DEPOIS da compra já importada pelo banco: a captura
 * fica (é o card que o dono vê na hora) e herda o fitid; o card do banco sai.
 * Só card do banco que o dono não editou e que veio de novo nesta rodada.
 */
export function capturasTardias(
  linhasConhecidas: LinhaOpenFinance[],
  existentes: ExistenteOF[]
): { atualizar: Vinculo[]; remover: string[] } {
  const porFitid = new Map(existentes.filter((e) => e.source === "openfinance" && e.fitid).map((e) => [e.fitid!, e]));
  const capturas = existentes.filter((e) => e.source === "apple_pay" && !e.fitid && e.column_id === "expense");
  const usados = new Set<string>();
  const atualizar: Vinculo[] = [];
  const remover: string[] = [];
  for (const exigirLoja of [true, false]) {
    for (const linha of linhasConhecidas) {
      const banco = porFitid.get(linha.fitid);
      if (!banco || remover.includes(banco.id) || banco.owner_edited_at) continue;
      if (linha.tipoConta !== "CREDIT" || linha.column_id !== "expense" || linha.kind !== "normal") continue;
      const captura = capturas
        .filter((e) => !usados.has(e.id) && (e.vault ?? "personal") === linha.vault && centavos(e.amount) === linha.amount
          && diasEntre(e.occurred_at, linha.occurred_at) <= 1 && (!exigirLoja || parecidas(e.merchant_key, linha.merchant_key)))
        .sort((a, b) => diasEntre(a.occurred_at, linha.occurred_at) - diasEntre(b.occurred_at, linha.occurred_at) || a.id.localeCompare(b.id))[0];
      if (captura) {
        usados.add(captura.id);
        atualizar.push({ id: captura.id, fitid: linha.fitid });
        remover.push(banco.id);
      }
    }
  }
  return { atualizar, remover };
}

/**
 * Transação recriada pela Pluggy (id novo) ou renovação anual (conta e ids novos):
 * reaproveita o card antigo em vez de duplicar. Vale para a mesma conta, ou para uma
 * conta que não existe mais com o mesmo nome; nunca para a conta de outro vínculo
 * ainda ativo (inclusive um que falhou nesta rodada). Mesma data, valor e loja.
 */
export function deduplicarRenovacao(
  linhas: LinhaOpenFinance[],
  existentes: ExistenteOF[],
  op: OpcoesConciliacao
): { inserir: LinhaOpenFinance[]; atualizar: Vinculo[] } {
  const antigos = existentes.filter((e) => e.source === "openfinance");
  const usados = new Set<string>();
  const inserir: LinhaOpenFinance[] = [];
  const atualizar: Vinculo[] = [];
  for (const linha of linhas) {
    const antigo = antigos.find((e) =>
      !usados.has(e.id)
      && e.fitid !== linha.fitid
      && (e.bank_account_id === linha.bank_account_id || (orfao(e, op) && e.card_label != null && e.card_label === linha.card_label))
      && (e.vault ?? "personal") === linha.vault
      && e.column_id === linha.column_id
      && e.occurred_at === linha.occurred_at
      && centavos(e.amount) === linha.amount
      && (e.merchant_key ?? null) === linha.merchant_key
    );
    if (antigo) {
      usados.add(antigo.id);
      atualizar.push({ id: antigo.id, fitid: linha.fitid });
    } else {
      inserir.push(linha);
    }
  }
  return { inserir, atualizar };
}

/**
 * O que sumiu da Pluggy dentro da janela (transação apagada ou cancelada) é removido.
 * Só cards do Open Finance desta conta que o dono nunca editou. O RPC confere de novo
 * no DELETE, para uma edição feita durante a sincronização também valer.
 */
export function janelaRemocoes(
  existentes: ExistenteOF[],
  recebidos: Set<string>,
  contaId: string,
  de: string,
  ate: string
): string[] {
  return existentes
    .filter((e) =>
      e.source === "openfinance"
      && e.bank_account_id === contaId
      && e.occurred_at >= de
      && e.occurred_at <= ate
      && e.fitid != null
      && !recebidos.has(e.fitid)
      && !e.owner_edited_at
    )
    .map((e) => e.id);
}

/**
 * Uma transferência pareada numa rodada anterior não volta a ser gasto ou renda só
 * porque a outra ponta saiu da janela desta rodada.
 */
export function manterTipoConfirmado(linhas: LinhaOpenFinance[], existentes: ExistenteOF[]): LinhaOpenFinance[] {
  const tipos = new Map(existentes.filter((e) => e.source === "openfinance" && e.fitid).map((e) => [e.fitid!, e.kind ?? "normal"]));
  return linhas.map((l) => {
    const anterior = tipos.get(l.fitid);
    return l.kind === "normal" && anterior && anterior !== "normal" ? { ...l, kind: anterior as LinhaOpenFinance["kind"] } : l;
  });
}
