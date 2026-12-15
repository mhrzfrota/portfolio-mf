// Gerado por pnpm build:api a partir de server/financas/openfinance.ts. Não edite.

// server/financas/openfinance.ts
import { createHash, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

// shared/financas/wallet.ts
var EXPENSE_CATEGORIES = [
  "\xC1gua",
  "Luz",
  "G\xE1s",
  "Apartamento",
  "Plano sa\xFAde",
  "Gasolina",
  "Alimenta\xE7\xE3o",
  "Moradia",
  "Transporte",
  "Sa\xFAde",
  "Lazer",
  "Assinaturas",
  "Tarifas e juros",
  "Outros"
];

// shared/financas/categorize.ts
function normalizeText(value) {
  return value.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
}
var DEFAULT_EXPENSE_RULES = [
  // Transporte
  ["uber", "Transporte"],
  ["99app", "Transporte"],
  ["99 tecnologia", "Transporte"],
  ["cabify", "Transporte"],
  ["metro", "Transporte"],
  ["onibus", "Transporte"],
  ["estacionamento", "Transporte"],
  ["pedagio", "Transporte"],
  ["sem parar", "Transporte"],
  // Estacionamento costuma vir só como "park" ou abreviado ("ESTAC").
  ["park", "Transporte"],
  ["parking", "Transporte"],
  ["estac ", "Transporte"],
  ["auto pecas", "Transporte"],
  ["autopecas", "Transporte"],
  // Juros e tarifas do banco (cheque especial, IOF, cesta de serviços).
  ["encargos", "Tarifas e juros"],
  ["encargo", "Tarifas e juros"],
  ["iof", "Tarifas e juros"],
  ["juros limite", "Tarifas e juros"],
  ["limite de cred", "Tarifas e juros"],
  ["tarifa", "Tarifas e juros"],
  ["cesta de servicos", "Tarifas e juros"],
  ["anuidade", "Tarifas e juros"],
  // Gasolina
  ["posto", "Gasolina"],
  ["ipiranga", "Gasolina"],
  ["shell", "Gasolina"],
  ["petrobras", "Gasolina"],
  ["combustivel", "Gasolina"],
  ["combustiveis", "Gasolina"],
  // Recarga de carro elétrico conta como combustível, não como conta de luz.
  ["tupinamba energia", "Gasolina"],
  ["recarga ev", "Gasolina"],
  ["eletroposto", "Gasolina"],
  ["spott", "Gasolina"],
  // Alimentação
  ["ifood", "Alimenta\xE7\xE3o"],
  ["ifd", "Alimenta\xE7\xE3o"],
  ["rappi", "Alimenta\xE7\xE3o"],
  // Intermediador de pagamento: o nome "mercado" não diz o que foi comprado.
  ["mercado pago", "Outros"],
  ["mercado", "Alimenta\xE7\xE3o"],
  ["alimentos", "Alimenta\xE7\xE3o"],
  ["supermerc", "Alimenta\xE7\xE3o"],
  ["atacad", "Alimenta\xE7\xE3o"],
  ["carrefour", "Alimenta\xE7\xE3o"],
  ["assai", "Alimenta\xE7\xE3o"],
  ["pao de acucar", "Alimenta\xE7\xE3o"],
  ["padaria", "Alimenta\xE7\xE3o"],
  ["restaurante", "Alimenta\xE7\xE3o"],
  ["lanchonete", "Alimenta\xE7\xE3o"],
  ["pizzaria", "Alimenta\xE7\xE3o"],
  ["hamburg", "Alimenta\xE7\xE3o"],
  ["burger", "Alimenta\xE7\xE3o"],
  ["mc donalds", "Alimenta\xE7\xE3o"],
  ["mcdonalds", "Alimenta\xE7\xE3o"],
  ["acai", "Alimenta\xE7\xE3o"],
  ["cafeteria", "Alimenta\xE7\xE3o"],
  ["hortifruti", "Alimenta\xE7\xE3o"],
  ["acougue", "Alimenta\xE7\xE3o"],
  // Bradesco corta o nome da loja: "SUPER CUMBUCO", "SUPER FRANGOLANDIA".
  ["super ", "Alimenta\xE7\xE3o"],
  ["mercadinho", "Alimenta\xE7\xE3o"],
  ["frango", "Alimenta\xE7\xE3o"],
  ["churrasc", "Alimenta\xE7\xE3o"],
  ["espetim", "Alimenta\xE7\xE3o"],
  ["espetinho", "Alimenta\xE7\xE3o"],
  ["sushi", "Alimenta\xE7\xE3o"],
  ["sushy", "Alimenta\xE7\xE3o"],
  ["sanduich", "Alimenta\xE7\xE3o"],
  ["picanha", "Alimenta\xE7\xE3o"],
  ["grill", "Alimenta\xE7\xE3o"],
  ["tempero", "Alimenta\xE7\xE3o"],
  ["delicias", "Alimenta\xE7\xE3o"],
  ["coffe", "Alimenta\xE7\xE3o"],
  ["cafe", "Alimenta\xE7\xE3o"],
  ["lanches", "Alimenta\xE7\xE3o"],
  ["sorvete", "Alimenta\xE7\xE3o"],
  // Saúde
  ["farmacia", "Sa\xFAde"],
  ["drogaria", "Sa\xFAde"],
  ["drogasil", "Sa\xFAde"],
  ["pague menos", "Sa\xFAde"],
  ["raia", "Sa\xFAde"],
  ["laboratorio", "Sa\xFAde"],
  ["clinica", "Sa\xFAde"],
  ["dentista", "Sa\xFAde"],
  ["pharma", "Sa\xFAde"],
  ["farma", "Sa\xFAde"],
  // Plano saúde
  ["unimed", "Plano sa\xFAde"],
  ["hapvida", "Plano sa\xFAde"],
  ["amil", "Plano sa\xFAde"],
  ["bradesco saude", "Plano sa\xFAde"],
  ["sulamerica", "Plano sa\xFAde"],
  // Assinaturas
  ["netflix", "Assinaturas"],
  ["spotify", "Assinaturas"],
  ["amazon prime", "Assinaturas"],
  ["prime video", "Assinaturas"],
  ["disney", "Assinaturas"],
  ["hbo", "Assinaturas"],
  ["max.com", "Assinaturas"],
  ["youtube premium", "Assinaturas"],
  ["apple.com", "Assinaturas"],
  ["apple com", "Assinaturas"],
  ["icloud", "Assinaturas"],
  ["google one", "Assinaturas"],
  ["chatgpt", "Assinaturas"],
  ["openai", "Assinaturas"],
  ["anthropic", "Assinaturas"],
  ["claude", "Assinaturas"],
  ["vivo", "Assinaturas"],
  ["claro", "Assinaturas"],
  ["tim s", "Assinaturas"],
  ["oi movel", "Assinaturas"],
  ["academia", "Assinaturas"],
  ["smart fit", "Assinaturas"],
  ["smartfit", "Assinaturas"],
  ["wellhub", "Assinaturas"],
  ["gympass", "Assinaturas"],
  // Moradia
  ["aluguel", "Moradia"],
  ["condominio", "Moradia"],
  ["imobiliaria", "Moradia"],
  ["iptu", "Moradia"],
  // Contas da casa
  ["enel", "Luz"],
  ["energia", "Luz"],
  ["equatorial", "Luz"],
  ["coelba", "Luz"],
  ["celpe", "Luz"],
  ["cemig", "Luz"],
  ["copel", "Luz"],
  ["light ", "Luz"],
  ["sabesp", "\xC1gua"],
  ["embasa", "\xC1gua"],
  ["compesa", "\xC1gua"],
  ["cagece", "\xC1gua"],
  ["caesb", "\xC1gua"],
  ["sanepar", "\xC1gua"],
  ["saneamento", "\xC1gua"],
  ["comgas", "G\xE1s"],
  ["ultragaz", "G\xE1s"],
  ["supergasbras", "G\xE1s"],
  ["copagaz", "G\xE1s"],
  // Lazer
  ["cinema", "Lazer"],
  ["cinemark", "Lazer"],
  ["ingresso", "Lazer"],
  ["steam", "Lazer"],
  ["playstation", "Lazer"],
  ["xbox", "Lazer"],
  ["nintendo", "Lazer"],
  ["show ", "Lazer"],
  ["bar ", "Lazer"],
  ["beach", "Lazer"],
  ["cervejaria", "Lazer"],
  ["hotel", "Lazer"],
  ["airbnb", "Lazer"],
  ["viagem", "Lazer"],
  ["booking", "Lazer"]
];
var INCOME_RULES = [
  ["salario", "Sal\xE1rio"],
  ["folha", "Sal\xE1rio"],
  ["pagamento de salario", "Sal\xE1rio"],
  ["remuneracao", "Sal\xE1rio"],
  ["pro labore", "Sal\xE1rio"],
  ["prolabore", "Sal\xE1rio"],
  ["rendimento", "Investimentos"],
  ["dividendo", "Investimentos"],
  ["juros", "Investimentos"],
  ["resgate", "Investimentos"],
  ["cashback", "B\xF4nus"],
  ["bonus", "B\xF4nus"],
  ["freela", "Freelancer"],
  ["nota fiscal", "Freelancer"]
];
function isExpenseCategory(value) {
  return EXPENSE_CATEGORIES.includes(value);
}
function toExpenseCategory(value) {
  return isExpenseCategory(value) ? value : "Outros";
}
function contemPalavra(texto3, chave) {
  const limpa = chave.trim();
  if (limpa.length > 4 && limpa === chave) return texto3.includes(chave);
  return new RegExp(`(^|[^a-z0-9])${limpa.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`).test(texto3);
}
function suggestCategory(description, userRules) {
  const normalized = normalizeText(description);
  const ordered = [...userRules].sort((a, b) => b.keyword.length - a.keyword.length);
  for (const rule of ordered) {
    if (rule.keyword && normalized.includes(rule.keyword)) return rule.category;
  }
  for (const [keyword, category] of DEFAULT_EXPENSE_RULES) {
    if (contemPalavra(normalized, keyword)) return category;
  }
  return null;
}
function suggestIncomeSource(description) {
  const normalized = normalizeText(description);
  for (const [keyword, source] of INCOME_RULES) {
    if (normalized.includes(keyword)) return source;
  }
  return "Outros";
}

// shared/financas/openfinance.ts
var FUSO = "America/Fortaleza";
var dia = new Intl.DateTimeFormat("sv-SE", { timeZone: FUSO });
function dataFortaleza(valor) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(valor)) return valor;
  const instante = new Date(valor);
  if (Number.isNaN(instante.getTime())) throw new Error("Data inv\xE1lida na transa\xE7\xE3o.");
  return dia.format(instante);
}
function chaveLoja(titulo) {
  const chave = normalizeText(titulo).replace(/[^a-z0-9]+/g, " ").replace(/\b[0-9]+\b/g, " ").replace(/ +/g, " ").trim();
  return chave || null;
}
function diasEntre(a, b) {
  return Math.abs(Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / 864e5;
}
var centavos = (valor) => Math.round(Math.abs(valor) * 100) / 100;
var so = (valor) => (valor ?? "").replace(/\D/g, "");
function texto(tx) {
  return normalizeText([tx.description, tx.descriptionRaw ?? ""].join(" "));
}
var contem = (alvo, termos) => termos.some((termo) => termo.length <= 4 ? new RegExp(`(^|[^a-z0-9])${termo}([^a-z0-9]|$)`).test(alvo) : alvo.includes(termo));
var PAGAMENTO_FATURA = [
  "pagamento de fatura",
  "pagamento fatura",
  "pgto fatura",
  "pag fatura",
  "pag fat",
  "fatura cartao",
  "pagamento cartao",
  "pagto cartao",
  "nu pagamento",
  "c6 fatura",
  "bradesco cartoes",
  "picpay card",
  "fatura do cartao"
];
var PAGAMENTO_NO_CARTAO = ["pagamento", "pgto", "pagto", "pag fatura", "pagamento recebido"];
var INVESTIMENTO = [
  "aplicacao",
  "resgate",
  "cdb",
  "rdb",
  "lci",
  "lca",
  "tesouro",
  "caixinha",
  "cofrinho",
  "porquinho",
  "guardado",
  "guardar",
  "invest",
  "poupanca",
  "rendimento"
];
var MESMA_TITULARIDADE = ["mesma titularidade", "entre contas", "transferencia entre contas", "transf entre contas"];
var SALARIO = ["salario", "folha", "remuneracao", "pro labore", "prolabore", "proventos"];
var operacao = (tx) => normalizeText(tx.operationType ?? "").replace(/[^a-z]+/g, " ");
var ehOperacaoFatura = (tx) => /fatura|card payment|credit card/.test(operacao(tx));
var ehPix = (tx, t) => contem(t, ["pix", "ted", "transferencia", "transf"]) || /pix|ted|transf/i.test(tx.operationType ?? "");
function documentosDoDono(contas) {
  return new Set(contas.map((c) => so(c.taxNumber)).filter((d) => d.length >= 11));
}
function contraparteDe(tx) {
  const doc = tx.type === "DEBIT" ? tx.paymentData?.receiver?.documentNumber?.value : tx.paymentData?.payer?.documentNumber?.value;
  return so(doc);
}
function paresDeTransferencia(todas2, contas) {
  const bancos = new Set(contas.filter((c) => c.type === "BANK").map((c) => c.id));
  const donos = documentosDoDono(contas);
  const elegivel = (tx) => {
    if (!bancos.has(tx.accountId) || !ehPix(tx, texto(tx))) return false;
    const doc = contraparteDe(tx);
    return !doc || donos.has(doc);
  };
  const saidas = todas2.filter((tx) => tx.type === "DEBIT" && elegivel(tx));
  const entradas = todas2.filter((tx) => tx.type === "CREDIT" && elegivel(tx));
  const pares = /* @__PURE__ */ new Set();
  for (const saida of saidas.sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))) {
    const par = entradas.filter((e) => !pares.has(e.id) && e.accountId !== saida.accountId && centavos(e.amount) === centavos(saida.amount) && diasEntre(dataFortaleza(e.date), dataFortaleza(saida.date)) <= 2).sort((a, b) => diasEntre(dataFortaleza(a.date), dataFortaleza(saida.date)) - diasEntre(dataFortaleza(b.date), dataFortaleza(saida.date)) || a.id.localeCompare(b.id))[0];
    if (par) {
      pares.add(saida.id);
      pares.add(par.id);
    }
  }
  return pares;
}
function classificar(tx, conta, ctx) {
  const t = texto(tx);
  const valor = centavos(tx.amount);
  const saida = tx.type === "DEBIT";
  const cartao = conta.type === "CREDIT";
  const categoriaPluggy = normalizeText(tx.category ?? "");
  const base = (kind) => ({ kind, column: saida ? "expense" : "income", category: null, incomeSource: null });
  const donos = documentosDoDono(ctx.contas);
  const pagador = so(tx.paymentData?.payer?.documentNumber?.value);
  const recebedor = so(tx.paymentData?.receiver?.documentNumber?.value);
  const contraparte = saida ? recebedor : pagador;
  const terceiro = Boolean(contraparte) && !donos.has(contraparte);
  const pareado = (ctx.pares ?? paresDeTransferencia(ctx.todas, ctx.contas)).has(tx.id);
  if (!cartao) {
    const deContaPropria = pagador && recebedor && pagador === recebedor || contraparte && donos.has(contraparte);
    if (deContaPropria && !saida && !pareado) {
      return { kind: "normal", column: "income", category: null, incomeSource: "Freelancer" };
    }
    if (deContaPropria) return base("transfer");
    if (!terceiro && contem(t, MESMA_TITULARIDADE) || categoriaPluggy.includes("mesma pessoa") || categoriaPluggy.includes("same person")) {
      return base("transfer");
    }
  }
  if (cartao && !saida && (ehOperacaoFatura(tx) || contem(t, PAGAMENTO_NO_CARTAO))) return base("card_payment");
  if (!cartao && saida) {
    if (ehOperacaoFatura(tx) || contem(t, PAGAMENTO_FATURA) || categoriaPluggy.includes("credit card payment") || categoriaPluggy.includes("pagamento de cartao")) {
      return base("card_payment");
    }
    const casaComCartao = ctx.todas.some((outra) => {
      const dela = ctx.contas.find((c) => c.id === outra.accountId);
      return dela?.type === "CREDIT" && outra.type === "CREDIT" && centavos(outra.amount) === valor && (ehOperacaoFatura(outra) || contem(texto(outra), PAGAMENTO_NO_CARTAO)) && diasEntre(dataFortaleza(outra.date), dataFortaleza(tx.date)) <= 3;
    });
    if (casaComCartao) return base("card_payment");
  }
  if (!cartao && !terceiro && (contem(t, INVESTIMENTO) || categoriaPluggy.startsWith("invest"))) {
    if (!saida && contem(t, ["rendimento", "juros", "dividendo"]) && !contem(t, ["resgate"])) {
      return { kind: "normal", column: "income", category: null, incomeSource: "Investimentos" };
    }
    return base("investment");
  }
  if (!cartao && (ctx.pares ?? paresDeTransferencia(ctx.todas, ctx.contas)).has(tx.id)) return base("transfer");
  if (cartao && !saida) return { kind: "refund", column: "income", category: null, incomeSource: null };
  if (saida) {
    const titulo = [tx.merchant?.name, tx.paymentData?.receiver?.name].filter(Boolean).join(" ") || tx.description;
    const dica = ehPix(tx, t) ? null : categoriaDaPluggy(categoriaPluggy);
    const category = suggestCategory(`${titulo} ${tx.description} ${tx.descriptionRaw ?? ""}`, ctx.regras) ?? dica ?? "Outros";
    return { kind: "normal", column: "expense", category, incomeSource: null };
  }
  const salario = contem(t, SALARIO) || categoriaPluggy.includes("salar");
  const daMinhaEmpresa = mesmoNome(tx.paymentData?.payer?.name, conta.owner);
  return {
    kind: "normal",
    column: "income",
    category: null,
    incomeSource: salario ? "Sal\xE1rio" : daMinhaEmpresa ? "Freelancer" : suggestIncomeSource(tx.description)
  };
}
function mesmoNome(pagador, titular) {
  if (!pagador || !titular) return false;
  const palavras = (v) => normalizeText(v).replace(/[^a-z ]+/g, " ").split(" ").filter((p) => p.length >= 3);
  const doPagador = new Set(palavras(pagador));
  const doTitular = palavras(titular);
  return doTitular.length >= 2 && doTitular.every((p) => doPagador.has(p));
}
var MAPA_PLUGGY = [
  [["eletricidade", "electricity"], "Luz"],
  [["agua", "water"], "\xC1gua"],
  [["gas"], "G\xE1s"],
  [["posto", "gasolina", "gas station", "fuel"], "Gasolina"],
  [["aluguel", "rent", "habitacao", "housing"], "Moradia"],
  [["comida", "food", "supermercado", "groceries", "restaurante", "eating out", "delivery"], "Alimenta\xE7\xE3o"],
  [["transporte", "transport", "taxi", "uber"], "Transporte"],
  [["saude", "health", "farmacia", "pharmacy", "dentista"], "Sa\xFAde"],
  [["lazer", "leisure", "entretenimento"], "Lazer"],
  [["servicos digitais", "digital services", "streaming", "telecom", "assinatura"], "Assinaturas"]
];
function categoriaDaPluggy(categoria) {
  if (!categoria) return null;
  for (const [termos, destino] of MAPA_PLUGGY) if (contem(categoria, termos)) return destino;
  return null;
}
var GENERICA = /^(pix|ted|doc|transf\w*|transfer[eê]ncia)( (enviad[oa]|recebid[oa]|realizad[oa]))?$/i;
function nomeProprio(nome) {
  if (nome !== nome.toUpperCase()) return nome;
  return nome.toLowerCase().replace(/(^|\s)(\p{L})/gu, (m, esp, l) => esp + l.toUpperCase()).replace(/\s(D[aeo]s?|E)\s/g, (m) => m.toLowerCase());
}
function limparDescricaoBanco(descricao) {
  let d = descricao.replace(/\s+/g, " ").trim().replace(/\s*-?\s*DOCTO:?\s*\S+$/i, "").trim();
  const compra = d.match(/^COMPRA (?:CARTAO|CART|CRT)(?: (?:VISA|ELO|MASTER\w*|DEB\w*|CRED\w*))*\s*-\s*(.+)$/i);
  if (compra) return nomeProprio(compra[1].trim());
  const pix = d.match(/^PIX (RECEBIDO|ENVIADO|TRANSF\w*)\s*-\s*(?:REM|DEST|PARA|DE)?:?\s*(.+?)(?:\s+\d{2}\/\d{2})?$/i);
  if (pix) return `Pix \xB7 ${nomeProprio(pix[2].trim())}`;
  if (/^ENCARGOS? LIMITE/i.test(d)) return "Juros do limite da conta";
  if (/^IOF S\/ UTILIZACAO LIMITE/i.test(d)) return "IOF do limite da conta";
  return d;
}
function tituloDe(tx) {
  let descricao = limparDescricaoBanco(tx.description || tx.descriptionRaw || "");
  const bruta = (tx.descriptionRaw ?? "").replace(/\s+/g, " ").trim();
  if (GENERICA.test(normalizeText(descricao)) && bruta && !GENERICA.test(normalizeText(bruta)) && normalizeText(bruta) !== normalizeText(descricao)) {
    descricao = bruta;
  }
  const outraPonta = (tx.type === "DEBIT" ? tx.paymentData?.receiver?.name : tx.paymentData?.payer?.name)?.replace(/\s+/g, " ").trim();
  const comNome = outraPonta && (!descricao || GENERICA.test(normalizeText(descricao))) ? `${descricao ? descricao.split(" ")[0].toUpperCase() === "PIX" ? "Pix" : descricao : "Pix"} \xB7 ${nomeProprio(outraPonta)}` : null;
  const bruto = (tx.merchant?.name || comNome || descricao || "Lan\xE7amento do banco").replace(/\s+/g, " ").trim();
  const meta = tx.creditCardMetadata;
  const parcela = meta?.installmentNumber && meta.totalInstallments && meta.totalInstallments > 1 ? ` (${meta.installmentNumber}/${meta.totalInstallments})` : "";
  return (bruto.slice(0, 120 - parcela.length) + parcela).trim();
}
function paraLinhas(transacoes, contas, link, regras, todas2 = transacoes) {
  const ctx = { contas, todas: todas2, regras, pares: paresDeTransferencia(todas2, contas) };
  const porId = new Map(contas.map((c) => [c.id, c]));
  return transacoes.map((tx) => {
    const conta = porId.get(tx.accountId);
    if (!conta) throw new Error("Transa\xE7\xE3o de uma conta desconhecida.");
    const c = classificar(tx, conta, ctx);
    const title = tituloDe(tx);
    const valor = centavos(tx.amountInAccountCurrency ?? tx.amount);
    if (!(valor > 0)) return null;
    const quando = conta.type === "CREDIT" && tx.creditCardMetadata?.purchaseDate && !tx.creditCardMetadata.installmentNumber ? tx.creditCardMetadata.purchaseDate : tx.date;
    return {
      id: `of-${tx.id}`,
      user_id: link.user_id,
      fitid: `of:${tx.id}`,
      source: "openfinance",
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
      tipoConta: conta.type
    };
  }).filter((linha) => linha !== null);
}
function parecidas(a, b) {
  if (!a || !b) return false;
  const pa = new Set(a.split(" ").filter((p) => p.length >= 4));
  return b.split(" ").some((p) => p.length >= 4 && pa.has(p));
}
var orfao = (e, op) => e.bank_account_id != null && !op.contasConhecidas.has(e.bank_account_id);
function conciliarApplePay(linhas, existentes, op) {
  const capturas = existentes.filter((e) => e.source === "apple_pay" && e.column_id === "expense");
  const livre = (e, linha) => !e.fitid || e.fitid.startsWith("of:") && (orfao(e, op) || e.bank_account_id === linha.bank_account_id);
  const elegiveis = linhas.filter((l) => l.tipoConta === "CREDIT" && l.column_id === "expense" && l.kind === "normal");
  const casa = (e, linha) => livre(e, linha) && (e.vault ?? "personal") === linha.vault && centavos(e.amount) === linha.amount && diasEntre(e.occurred_at, linha.occurred_at) <= 1;
  const usados = /* @__PURE__ */ new Set();
  const ligadas = /* @__PURE__ */ new Map();
  for (const exigirLoja of [true, false]) {
    for (const linha of elegiveis) {
      if (ligadas.has(linha.fitid)) continue;
      const candidato = capturas.filter((e) => !usados.has(e.id) && casa(e, linha) && (!exigirLoja || parecidas(e.merchant_key, linha.merchant_key))).sort((a, b) => diasEntre(a.occurred_at, linha.occurred_at) - diasEntre(b.occurred_at, linha.occurred_at) || a.id.localeCompare(b.id))[0];
      if (candidato) {
        usados.add(candidato.id);
        ligadas.set(linha.fitid, candidato.id);
      }
    }
  }
  return {
    inserir: linhas.filter((l) => !ligadas.has(l.fitid)),
    atualizar: linhas.flatMap((l) => ligadas.has(l.fitid) ? [{ id: ligadas.get(l.fitid), fitid: l.fitid }] : [])
  };
}
function capturasTardias(linhasConhecidas, existentes) {
  const porFitid = new Map(existentes.filter((e) => e.source === "openfinance" && e.fitid).map((e) => [e.fitid, e]));
  const capturas = existentes.filter((e) => e.source === "apple_pay" && !e.fitid && e.column_id === "expense");
  const usados = /* @__PURE__ */ new Set();
  const atualizar = [];
  const remover = [];
  for (const exigirLoja of [true, false]) {
    for (const linha of linhasConhecidas) {
      const banco = porFitid.get(linha.fitid);
      if (!banco || remover.includes(banco.id) || banco.owner_edited_at) continue;
      if (linha.tipoConta !== "CREDIT" || linha.column_id !== "expense" || linha.kind !== "normal") continue;
      const captura = capturas.filter((e) => !usados.has(e.id) && (e.vault ?? "personal") === linha.vault && centavos(e.amount) === linha.amount && diasEntre(e.occurred_at, linha.occurred_at) <= 1 && (!exigirLoja || parecidas(e.merchant_key, linha.merchant_key))).sort((a, b) => diasEntre(a.occurred_at, linha.occurred_at) - diasEntre(b.occurred_at, linha.occurred_at) || a.id.localeCompare(b.id))[0];
      if (captura) {
        usados.add(captura.id);
        atualizar.push({ id: captura.id, fitid: linha.fitid });
        remover.push(banco.id);
      }
    }
  }
  return { atualizar, remover };
}
function deduplicarRenovacao(linhas, existentes, op) {
  const antigos = existentes.filter((e) => e.source === "openfinance");
  const usados = /* @__PURE__ */ new Set();
  const inserir = [];
  const atualizar = [];
  for (const linha of linhas) {
    const antigo = antigos.find(
      (e) => !usados.has(e.id) && e.fitid !== linha.fitid && (e.bank_account_id === linha.bank_account_id || orfao(e, op) && e.card_label != null && e.card_label === linha.card_label) && (e.vault ?? "personal") === linha.vault && e.column_id === linha.column_id && e.occurred_at === linha.occurred_at && centavos(e.amount) === linha.amount && (e.merchant_key ?? null) === linha.merchant_key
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
function janelaRemocoes(existentes, recebidos, contaId, de, ate) {
  return existentes.filter(
    (e) => e.source === "openfinance" && e.bank_account_id === contaId && e.occurred_at >= de && e.occurred_at <= ate && e.fitid != null && !recebidos.has(e.fitid) && !e.owner_edited_at
  ).map((e) => e.id);
}
function manterTipoConfirmado(linhas, existentes) {
  const tipos = new Map(existentes.filter((e) => e.source === "openfinance" && e.fitid).map((e) => [e.fitid, e.kind ?? "normal"]));
  return linhas.map((l) => {
    const anterior = tipos.get(l.fitid);
    return l.kind === "normal" && anterior && anterior !== "normal" ? { ...l, kind: anterior } : l;
  });
}

// shared/financas/pluggy.ts
import { z } from "zod";
var ORIGEM = "https://api.pluggy.ai";
var LIMITE_PAGINAS_TRANSACOES = 20;
var mensagens = {
  AUTENTICACAO: "Falha na autentica\xE7\xE3o com a Pluggy.",
  CLIENT_SECRET_EXPIRED: "O segredo de cliente da Pluggy expirou.",
  CONSULTA: "A Pluggy n\xE3o concluiu a consulta.",
  REDE: "Falha de comunica\xE7\xE3o com a Pluggy.",
  TEMPO_ESGOTADO: "Tempo de resposta da Pluggy esgotado.",
  PARAMETROS_INVALIDOS: "Par\xE2metros inv\xE1lidos para a consulta \xE0 Pluggy.",
  RESPOSTA_INVALIDA: "Resposta inv\xE1lida ou incompleta da Pluggy.",
  PAGINACAO_INVALIDA: "Pagina\xE7\xE3o inv\xE1lida ou inconsistente da Pluggy.",
  LIMITE_PAGINAS: "A consulta de transa\xE7\xF5es excede o limite de 20 p\xE1ginas."
};
var ErroPluggy = class extends Error {
  constructor(codigo) {
    super(mensagens[codigo]);
    this.codigo = codigo;
    this.name = "ErroPluggy";
  }
};
var texto2 = z.string().refine((valor) => valor.trim().length > 0);
var dataCivil = z.iso.date();
var data = z.union([dataCivil, z.iso.datetime({ offset: true, local: true })]);
var numeroOpcional = z.number().nullish();
var textoOpcional = z.string().nullish();
var errosDoItem = /* @__PURE__ */ new Map([
  ["USER_AUTHORIZATION_EXPIRED", "A autoriza\xE7\xE3o banc\xE1ria expirou."],
  ["USER_AUTHORIZATION_NOT_GRANTED", "A autoriza\xE7\xE3o banc\xE1ria n\xE3o foi concedida."],
  ["INVALID_CREDENTIALS", "A institui\xE7\xE3o recusou as credenciais da conex\xE3o."],
  ["ACCOUNT_LOCKED", "A institui\xE7\xE3o bloqueou a conta."],
  ["ACCOUNT_NEEDS_ACTION", "A conex\xE3o exige uma a\xE7\xE3o na institui\xE7\xE3o."],
  ["SITE_NOT_AVAILABLE", "A institui\xE7\xE3o est\xE1 indispon\xEDvel."],
  ["CONNECTION_ERROR", "Falha na conex\xE3o com a institui\xE7\xE3o."]
]);
var erroDoItem = z.object({ code: texto2, message: textoOpcional }).transform(({ code }) => {
  const message = errosDoItem.get(code);
  return message ? { code, message } : { code: "ERRO_ITEM", message: "A institui\xE7\xE3o informou um erro na conex\xE3o." };
});
var esquemaItem = z.object({
  id: texto2,
  status: texto2.nullish(),
  executionStatus: texto2.nullish(),
  consentExpiresAt: data.nullish(),
  lastUpdatedAt: data.nullish(),
  error: erroDoItem.nullish(),
  connector: z.object({ name: texto2 }).nullish()
});
var esquemaConta = z.object({
  id: texto2,
  itemId: texto2.optional(),
  type: z.enum(["BANK", "CREDIT"]),
  subtype: textoOpcional,
  name: texto2,
  marketingName: textoOpcional,
  number: textoOpcional,
  balance: z.number(),
  taxNumber: textoOpcional,
  owner: textoOpcional,
  currencyCode: textoOpcional,
  creditData: z.object({
    creditLimit: numeroOpcional,
    availableCreditLimit: numeroOpcional,
    balanceCloseDate: data.nullish(),
    balanceDueDate: data.nullish(),
    minimumPayment: numeroOpcional,
    brand: textoOpcional
  }).nullish()
});
var participante = z.object({
  name: textoOpcional,
  documentNumber: z.object({ value: textoOpcional }).nullish()
}).nullish();
var esquemaTransacao = z.object({
  id: texto2,
  accountId: texto2,
  // Alguns bancos mandam descrição vazia: o título cai para o nome da loja ou um texto padrão.
  description: z.string(),
  descriptionRaw: textoOpcional,
  amount: z.number(),
  amountInAccountCurrency: numeroOpcional,
  date: data,
  type: z.enum(["DEBIT", "CREDIT"]),
  status: z.enum(["PENDING", "POSTED"]),
  category: textoOpcional,
  categoryId: textoOpcional,
  operationType: textoOpcional,
  paymentData: z.object({
    payer: participante,
    receiver: participante,
    paymentMethod: textoOpcional
  }).nullish(),
  creditCardMetadata: z.object({
    installmentNumber: z.int().nonnegative().nullish(),
    totalInstallments: z.int().nonnegative().nullish(),
    totalAmount: numeroOpcional,
    purchaseDate: data.nullish(),
    billId: textoOpcional
  }).nullish(),
  merchant: z.object({ name: textoOpcional, businessName: textoOpcional }).nullish()
});
var esquemaInvestimento = z.object({
  id: texto2,
  itemId: texto2.optional(),
  name: texto2,
  type: texto2,
  balance: numeroOpcional,
  amount: numeroOpcional,
  status: textoOpcional
});
var esquemaFatura = z.object({
  id: texto2,
  accountId: texto2.optional(),
  dueDate: data,
  billClosingDate: data.nullish(),
  closeDate: data.nullish(),
  totalAmount: z.number(),
  minimumPaymentAmount: numeroOpcional
}).transform(
  ({ billClosingDate, ...fatura }) => billClosingDate === void 0 ? fatura : { ...fatura, closeDate: billClosingDate ?? fatura.closeDate ?? null }
);
function validar(esquema, dados) {
  const leitura = esquema.safeParse(dados);
  if (!leitura.success) throw new ErroPluggy("RESPOSTA_INVALIDA");
  return leitura.data;
}
var esquemaChave = z.object({ apiKey: z.string().regex(/^[!-~]+$/) });
var erroAutenticacao = z.object({ codeDescription: z.literal("CLIENT_SECRET_EXPIRED") });
var paginaTransacoes = z.object({ results: esquemaTransacao.array(), next: texto2.nullable() });
var contagem = z.int().nonnegative();
var metadadosPagina = z.object({
  page: z.int().positive().optional(),
  totalPages: contagem.optional(),
  total: contagem.optional(),
  next: z.null().optional()
});
function adicionar(recebidos, acumulados, ids, filtro, esperado) {
  for (const registro of recebidos) {
    if (ids.has(registro.id) || registro[filtro] !== void 0 && registro[filtro] !== esperado) {
      throw new ErroPluggy("RESPOSTA_INVALIDA");
    }
    ids.add(registro.id);
    acumulados.push(registro);
  }
}
function urlFiltrada(caminho, filtro, id) {
  if (!texto2.safeParse(id).success) throw new ErroPluggy("PARAMETROS_INVALIDOS");
  const url = new URL(caminho, ORIGEM);
  url.searchParams.set(filtro, id);
  return url;
}
function proximaPorCursor(inicial, consulta, visitados) {
  if (!consulta.startsWith("?") || /[#\\\s]/u.test(consulta)) throw new ErroPluggy("PAGINACAO_INVALIDA");
  const parametros = new URLSearchParams(consulta);
  const cursores = parametros.getAll("after");
  if (cursores.length !== 1 || !cursores[0].trim() || visitados.has(cursores[0])) {
    throw new ErroPluggy("PAGINACAO_INVALIDA");
  }
  for (const [nome, valor] of parametros) {
    if (nome !== "after" && (inicial.searchParams.get(nome) !== valor || parametros.getAll(nome).length !== 1)) {
      throw new ErroPluggy("PAGINACAO_INVALIDA");
    }
  }
  const proxima = new URL(inicial);
  proxima.searchParams.set("after", cursores[0]);
  visitados.add(cursores[0]);
  return proxima;
}
function criarPluggy({ clientId, clientSecret, fetch: enviar = globalThis.fetch }) {
  let sessao;
  async function chamar(url, opcoes) {
    const sinal = AbortSignal.timeout(2e4);
    let resposta;
    try {
      resposta = await enviar(url, { ...opcoes, signal: sinal, redirect: "error" });
    } catch {
      throw new ErroPluggy(sinal.aborted ? "TEMPO_ESGOTADO" : "REDE");
    }
    const autenticando = url.pathname === "/auth";
    let dados;
    if (resposta.status === 200 || autenticando && [201, 401].includes(resposta.status)) {
      try {
        dados = await resposta.json();
      } catch {
        if (sinal.aborted) throw new ErroPluggy("TEMPO_ESGOTADO");
        if (resposta.status !== 401) throw new ErroPluggy("RESPOSTA_INVALIDA");
      }
    } else {
      await resposta.body?.cancel().catch(() => {
      });
    }
    return { status: resposta.status, dados };
  }
  async function autenticar() {
    if (!clientId.trim() || !clientSecret.trim()) throw new ErroPluggy("AUTENTICACAO");
    const { status, dados } = await chamar(new URL("/auth", ORIGEM), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clientId, clientSecret })
    });
    if (status === 401 && erroAutenticacao.safeParse(dados).success) throw new ErroPluggy("CLIENT_SECRET_EXPIRED");
    if (status !== 200 && status !== 201) throw new ErroPluggy("AUTENTICACAO");
    return validar(esquemaChave, dados).apiKey;
  }
  async function consultar(url, repetir = true) {
    sessao ??= autenticar().catch((erro) => {
      sessao = void 0;
      throw erro;
    });
    const usada = sessao;
    const resposta = await chamar(url, { method: "GET", headers: { "X-API-KEY": await usada } });
    if (resposta.status === 401) {
      if (sessao === usada) sessao = void 0;
      if (repetir) return consultar(url, false);
    }
    return resposta;
  }
  function exigirSucesso(status) {
    if (status === 401) throw new ErroPluggy("AUTENTICACAO");
    if (status !== 200) throw new ErroPluggy("CONSULTA");
  }
  async function listar(caminho, filtro, id, esquema) {
    const url = urlFiltrada(caminho, filtro, id);
    const esquemaPagina = metadadosPagina.extend({ results: esquema.array() });
    const acumulados = [];
    const ids = /* @__PURE__ */ new Set();
    let paginasPrevistas;
    let totalPrevisto;
    for (let numero = 1; ; numero++) {
      if (numero > 1) url.searchParams.set("page", String(numero));
      const { status, dados } = await consultar(url);
      if (caminho === "/bills" && status >= 400 && status < 500) return [];
      exigirSucesso(status);
      const pagina = validar(esquemaPagina, dados);
      if (pagina.page !== void 0 && pagina.page !== numero || pagina.totalPages === void 0 && (pagina.page !== void 0 || pagina.total !== void 0) || paginasPrevistas !== void 0 && pagina.totalPages !== paginasPrevistas || totalPrevisto !== void 0 && pagina.total !== totalPrevisto || pagina.totalPages === 0 && pagina.results.length > 0 || (pagina.totalPages ?? 1) > 1 && !pagina.results.length) throw new ErroPluggy("PAGINACAO_INVALIDA");
      paginasPrevistas = pagina.totalPages;
      totalPrevisto = pagina.total;
      adicionar(pagina.results, acumulados, ids, filtro, id);
      if (numero >= (paginasPrevistas ?? 1)) {
        if (totalPrevisto !== void 0 && totalPrevisto !== acumulados.length) throw new ErroPluggy("PAGINACAO_INVALIDA");
        return acumulados;
      }
    }
  }
  return {
    async item(id) {
      if (!texto2.safeParse(id).success || !id.isWellFormed() || id === "." || id === "..") {
        throw new ErroPluggy("PARAMETROS_INVALIDOS");
      }
      const { status, dados } = await consultar(new URL("/items/" + encodeURIComponent(id), ORIGEM));
      exigirSucesso(status);
      const item = validar(esquemaItem, dados);
      if (item.id !== id) throw new ErroPluggy("RESPOSTA_INVALIDA");
      return item;
    },
    contas: (itemId) => listar("/accounts", "itemId", itemId, esquemaConta),
    investimentos: (itemId) => listar("/investments", "itemId", itemId, esquemaInvestimento),
    faturas: (accountId) => listar("/bills", "accountId", accountId, esquemaFatura),
    async transacoes(accountId, de, ate) {
      if (!dataCivil.safeParse(de).success || !dataCivil.safeParse(ate).success || de > ate) {
        throw new ErroPluggy("PARAMETROS_INVALIDOS");
      }
      const inicial = urlFiltrada("/v2/transactions", "accountId", accountId);
      inicial.searchParams.set("dateFrom", de);
      inicial.searchParams.set("dateTo", ate);
      let url = inicial;
      const acumuladas = [];
      const ids = /* @__PURE__ */ new Set();
      const cursores = /* @__PURE__ */ new Set();
      for (let numero = 1; ; numero++) {
        const { status, dados } = await consultar(url);
        exigirSucesso(status);
        const pagina = validar(paginaTransacoes, dados);
        adicionar(pagina.results, acumuladas, ids, "accountId", accountId);
        if (pagina.next === null) return acumuladas;
        if (numero === LIMITE_PAGINAS_TRANSACOES) throw new ErroPluggy("LIMITE_PAGINAS");
        url = proximaPorCursor(inicial, pagina.next, cursores);
      }
    }
  };
}

// server/financas/openfinance.ts
var config = { maxDuration: 60 };
var Falha = class extends Error {
  http;
  constructor(mensagem2, http = 500) {
    super(mensagem2);
    this.http = http;
  }
};
function mensagem(erro) {
  return erro instanceof Falha || erro instanceof ErroPluggy ? erro.message : "N\xE3o foi poss\xEDvel sincronizar a conex\xE3o.";
}
function exigir(env, nome) {
  const valor = env[nome]?.trim();
  if (!valor) throw new Falha("Configure " + nome + ".", 503);
  return valor;
}
function fetchAte(fim) {
  return (input, init) => {
    const prazo = AbortSignal.timeout(Math.max(1, fim - Date.now()));
    const anterior = init?.signal ?? (input instanceof Request ? input.signal : null);
    return fetch(input, { ...init, signal: anterior ? AbortSignal.any([anterior, prazo]) : prazo });
  };
}
function dataCivil2(agora) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Fortaleza" }).format(agora);
}
function janelaDe(link, ate) {
  const inicio = /* @__PURE__ */ new Date(ate + "T12:00:00Z");
  if (link.last_sync_at) inicio.setUTCDate(inicio.getUTCDate() - 39);
  else {
    inicio.setUTCDate(1);
    inicio.setUTCMonth(inicio.getUTCMonth() - 1);
  }
  return { de: inicio.toISOString().slice(0, 10), ate };
}
async function todas(pagina) {
  const linhas = [];
  let cursor = null;
  for (; ; ) {
    const { data: data2, error } = await pagina(cursor);
    if (error || !data2) throw new Falha("N\xE3o foi poss\xEDvel carregar os dados de Finan\xE7as.");
    if (!data2.length) return linhas;
    const proximo = data2[data2.length - 1].id;
    if (proximo === cursor) throw new Falha("Leitura incompleta dos dados de Finan\xE7as.");
    linhas.push(...data2);
    cursor = proximo;
  }
}
async function carregarBase(db, dono, inicio) {
  const [links, existentes, regras, contasDoBanco] = await Promise.all([
    todas((apos) => {
      const q = db.from("frtcash_bank_links").select("*").eq("user_id", dono).eq("sync_started_at", inicio).order("id").limit(500);
      return apos ? q.gt("id", apos) : q;
    }),
    todas((apos) => {
      const q = db.from("frtcash_cards").select("id,user_id,source,fitid,bank_account_id,card_label,merchant_key,occurred_at,amount,created_at,updated_at,column_id,vault,kind,owner_edited_at").eq("user_id", dono).in("source", ["apple_pay", "openfinance"]).order("id").limit(500);
      return apos ? q.gt("id", apos) : q;
    }),
    todas((apos) => {
      const q = db.from("frtcash_category_rules").select("id,keyword,category").eq("user_id", dono).order("id").limit(500);
      return apos ? q.gt("id", apos) : q;
    }),
    todas((apos) => {
      const q = db.from("frtcash_bank_accounts").select("id,link_id").eq("user_id", dono).order("id").limit(500);
      return apos ? q.gt("id", apos) : q;
    })
  ]);
  return {
    links,
    existentes,
    contasDoBanco,
    regras: regras.map((r) => ({ keyword: r.keyword, category: toExpenseCategory(r.category) }))
  };
}
async function estado(db, link, inicio, campos) {
  const { data: data2, error } = await db.from("frtcash_bank_links").update(campos).eq("id", link.id).eq("user_id", link.user_id).eq("item_id", link.item_id).eq("vault", link.vault).eq("sync_started_at", inicio).select("id").maybeSingle();
  if (error || !data2) throw new Falha("N\xE3o foi poss\xEDvel atualizar o estado da conex\xE3o.");
}
async function registrarFalha(db, link, inicio, status, causa) {
  let erro = mensagem(causa);
  try {
    await estado(db, link, inicio, { last_error: erro });
  } catch {
    erro += " Falha ao salvar o estado da conex\xE3o.";
  }
  return { bank_name: link.bank_name, status, novos: 0, atualizados: 0, removidos: 0, erro };
}
async function lerLink(db, pluggy, link, inicio, janela) {
  const ate = janela.ate;
  let status = link.status ?? "DESCONHECIDO";
  try {
    const item = await pluggy.item(link.item_id);
    status = item.status && /^[A-Z_]{1,40}$/.test(item.status) ? item.status : "DESCONHECIDO";
    await estado(db, link, inicio, { status, consent_expires_at: item.consentExpiresAt ?? null });
    if (item.error || status !== "UPDATED" || item.executionStatus && item.executionStatus !== "SUCCESS") {
      throw new Falha("A coleta do banco est\xE1 incompleta. Confira a conex\xE3o e o consentimento no Meu Pluggy.");
    }
    if (item.consentExpiresAt && Date.parse(item.consentExpiresAt) <= Date.now()) {
      throw new Falha("A autoriza\xE7\xE3o deste banco venceu. Renove no Meu Pluggy.");
    }
    const [contas, investimentos] = await Promise.all([pluggy.contas(link.item_id), pluggy.investimentos(link.item_id)]);
    if (!contas.length) throw new Falha("A Pluggy n\xE3o devolveu nenhuma conta deste banco. Confira a conex\xE3o no Meu Pluggy.");
    const leituras = await Promise.all(contas.map(async (conta) => {
      const [transacoes, faturas] = await Promise.all([
        pluggy.transacoes(conta.id, janela.de, ate),
        conta.type === "CREDIT" ? pluggy.faturas(conta.id) : Promise.resolve([])
      ]);
      if (transacoes.some((tx) => tx.accountId !== conta.id)) throw new Falha("A transa\xE7\xE3o veio associada a outra conta.");
      return { conta, transacoes, faturas };
    }));
    return { extrato: {
      link,
      status,
      janela,
      contas,
      investimentos,
      transacoes: leituras.flatMap((l) => l.transacoes),
      faturas: new Map(leituras.map((l) => [l.conta.id, l.faturas]))
    } };
  } catch (erro) {
    return { resultado: await registrarFalha(db, link, inicio, status, erro) };
  }
}
function diaBancario(data2) {
  return data2?.match(/^\d{4}-\d{2}-\d{2}/)?.[0] ?? null;
}
function contaParaBanco(conta, faturas, hoje) {
  const credito = conta.creditData;
  const vencimentoConta = diaBancario(credito?.balanceDueDate);
  const ordenadas = faturas.filter((f) => diaBancario(f.dueDate)).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  const fatura = vencimentoConta ? ordenadas.find((f) => diaBancario(f.dueDate) === vencimentoConta) : ordenadas.find((f) => f.dueDate.slice(0, 10) >= hoje) ?? ordenadas.at(-1);
  return {
    id: conta.id,
    type: conta.type,
    subtype: conta.subtype ?? null,
    name: conta.marketingName?.trim() || conta.name,
    number: conta.number?.replace(/\D/g, "").slice(-4) || null,
    balance: conta.balance,
    credit_limit: credito?.creditLimit ?? null,
    available_credit: credito?.availableCreditLimit ?? null,
    bill_due_date: diaBancario(fatura?.dueDate) ?? vencimentoConta,
    bill_close_date: diaBancario(fatura?.closeDate) ?? diaBancario(credito?.balanceCloseDate)
  };
}
async function aplicar(db, inicio, leituras, existentes, regras, contasDoBanco) {
  const extratos = leituras.flatMap((l) => "extrato" in l ? [l.extrato] : []);
  const resultados = /* @__PURE__ */ new Map();
  const contas = extratos.flatMap((e) => e.contas);
  const transacoes = extratos.flatMap((e) => e.transacoes);
  const pacotes = [];
  for (const extrato of extratos) {
    try {
      const linhas = manterTipoConfirmado(paraLinhas(extrato.transacoes, contas, extrato.link, regras, transacoes), existentes);
      pacotes.push({ extrato, linhas });
    } catch (erro) {
      resultados.set(extrato.link.id, await registrarFalha(db, extrato.link, inicio, extrato.status, erro));
    }
  }
  const todasLinhas = pacotes.flatMap((p) => p.linhas);
  const recebidos = new Set(todasLinhas.map((l) => l.fitid));
  const conhecidos = new Set(existentes.map((e) => e.fitid));
  const novas = todasLinhas.filter((l) => !conhecidos.has(l.fitid));
  const candidatos = existentes.filter((e) => !e.fitid || !recebidos.has(e.fitid));
  const lidos = new Set(pacotes.map((p) => p.extrato.link.id));
  const op = { contasConhecidas: /* @__PURE__ */ new Set([
    ...pacotes.flatMap((p) => p.extrato.contas.map((c) => c.id)),
    ...contasDoBanco.filter((c) => !lidos.has(c.link_id)).map((c) => c.id)
  ]) };
  const apple = conciliarApplePay(novas, candidatos, op);
  const renovacao = deduplicarRenovacao(apple.inserir, candidatos, op);
  const tardias = capturasTardias(todasLinhas.filter((l) => conhecidos.has(l.fitid)), existentes);
  const matches = [...apple.atualizar, ...renovacao.atualizar, ...tardias.atualizar];
  const removerTardias = new Set(tardias.remover);
  const origem = new Map(existentes.map((e) => [e.id, e]));
  const conciliados = new Map(matches.map((m) => [m.fitid, m.id]));
  const reservados = new Set(matches.map((m) => m.id));
  for (const { extrato, linhas } of pacotes) {
    const { link, status, janela } = extrato;
    try {
      const cards = linhas.map((l) => {
        const { tipoConta: _tipo, ...registro } = l;
        const id = conciliados.get(l.fitid);
        return id ? { ...registro, match_id: id, prior_fitid: origem.get(id)?.fitid ?? null } : registro;
      });
      const contasDoVinculo = new Set(extrato.contas.map((c) => c.id));
      const remocoes = [
        ...extrato.contas.flatMap((c) => janelaRemocoes(existentes, recebidos, c.id, janela.de, janela.ate)),
        ...existentes.filter((e) => removerTardias.has(e.id) && e.bank_account_id && contasDoVinculo.has(e.bank_account_id)).map((e) => e.id)
      ].filter((id) => !reservados.has(id));
      const investimentos = extrato.investimentos.filter((i) => ["ACTIVE", "ATIVO"].includes((i.status ?? "ACTIVE").toUpperCase())).map((i) => ({ id: i.id, name: i.name, type: i.type, balance: i.balance ?? i.amount ?? null }));
      const { data: data2, error } = await db.rpc("frtcash_apply_bank_sync", {
        p_user_id: link.user_id,
        p_link_id: link.id,
        p_started_at: inicio,
        p_item_id: link.item_id,
        p_vault: link.vault,
        p_de: janela.de,
        p_ate: janela.ate,
        p_removals: remocoes,
        p_cards: cards,
        p_investments: investimentos,
        p_accounts: extrato.contas.map((c) => contaParaBanco(c, extrato.faturas.get(c.id) ?? [], janela.ate))
      });
      if (error || !data2) throw new Falha("N\xE3o foi poss\xEDvel gravar os dados desta conex\xE3o.");
      resultados.set(link.id, { bank_name: link.bank_name, status, novos: data2.novos, atualizados: data2.atualizados, removidos: data2.removidos });
    } catch (erro) {
      resultados.set(link.id, await registrarFalha(db, link, inicio, status, erro));
    }
  }
  return leituras.map((l) => "resultado" in l ? l.resultado : resultados.get(l.extrato.link.id));
}
async function sincronizar(db, pluggy, dono, ate) {
  const { data: inicio, error } = await db.rpc("frtcash_claim_bank_sync", { p_user_id: dono });
  if (error) throw new Falha("N\xE3o foi poss\xEDvel iniciar a sincroniza\xE7\xE3o.");
  if (!inicio) throw new Falha("J\xE1 existe uma sincroniza\xE7\xE3o em andamento.", 409);
  try {
    const base = await carregarBase(db, dono, inicio);
    const de = base.links.map((link) => janelaDe(link, ate).de).sort()[0] ?? ate;
    const leituras = await Promise.all(base.links.map((link) => lerLink(db, pluggy, link, inicio, { de, ate })));
    return await aplicar(db, inicio, leituras, base.existentes, base.regras, base.contasDoBanco);
  } finally {
    const { error: error2 } = await db.from("frtcash_bank_links").update({ sync_started_at: null }).eq("user_id", dono).eq("sync_started_at", inicio);
    if (error2) throw new Falha("N\xE3o foi poss\xEDvel liberar a sincroniza\xE7\xE3o. Tente novamente em cinco minutos.");
  }
}
async function executarOpenFinance(req, res, deps = {}) {
  const agora = deps.agora ?? (() => /* @__PURE__ */ new Date());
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
    if (!token) throw new Falha("Autoriza\xE7\xE3o ausente.", 401);
    if (req.method === "GET") {
      const hash = (s) => createHash("sha256").update(s).digest();
      if (!timingSafeEqual(hash(token), hash(exigir(env, "CRON_SECRET")))) throw new Falha("Autoriza\xE7\xE3o inv\xE1lida.", 401);
    }
    const dono = exigir(env, "FINANCAS_DONO_ID");
    const url = exigir(env, "VITE_SUPABASE_URL");
    const opcoes = {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      global: { fetch: fetchAte(comeco + 57e3) }
    };
    if (req.method === "POST") {
      const chave = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() || exigir(env, "VITE_SUPABASE_ANON_KEY");
      const auth = deps.auth ?? createClient(url, chave, opcoes).auth;
      const { data: data2, error } = await auth.getUser(token);
      if (error || !data2.user) throw new Falha("Sess\xE3o inv\xE1lida.", 401);
      if (data2.user.id !== dono) throw new Falha("Acesso restrito ao dono.", 403);
    }
    const clientId = exigir(env, "PLUGGY_CLIENT_ID"), clientSecret = exigir(env, "PLUGGY_CLIENT_SECRET");
    const db = deps.db ?? createClient(url, exigir(env, "SUPABASE_SERVICE_ROLE_KEY"), opcoes);
    const pluggy = deps.pluggy ?? criarPluggy({ clientId, clientSecret, fetch: fetchAte(comeco + 43e3) });
    const links = await sincronizar(db, pluggy, dono, dataCivil2(agora()));
    return res.status(200).json({ ok: links.every((link) => !link.erro), links, terminou_em: agora().toISOString() });
  } catch (erro) {
    return res.status(erro instanceof Falha ? erro.http : 500).json({ ok: false, erro: mensagem(erro), links: [], terminou_em: agora().toISOString() });
  }
}
var openfinance_default = executarOpenFinance;
export {
  config,
  openfinance_default as default,
  executarOpenFinance
};
