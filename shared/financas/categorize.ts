import { EXPENSE_CATEGORIES, type ExpenseCategory, type IncomeSource } from "./wallet.ts";

export interface CategoryRule {
  keyword: string; // já normalizado (minúsculo, sem acento)
  category: ExpenseCategory;
}

/** Minúsculas, sem acentos e com espaços colapsados, base de toda comparação. */
export function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Extrai de uma descrição de extrato uma palavra-chave estável para virar
 * regra: remove números, datas e códigos que mudam a cada compra.
 * "IFD*IFOOD BR 12/06 3x" -> "ifd ifood br"
 */
export function keywordFromDescription(description: string): string {
  const words = normalizeText(description)
    .replace(/[*_/\\|#-]/g, " ")
    .replace(/\b\d+[.,]?\d*\b/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .filter((word) => word.length > 1);

  return words.slice(0, 3).join(" ");
}

const DEFAULT_EXPENSE_RULES: [string, ExpenseCategory][] = [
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
  ["ifood", "Alimentação"],
  ["ifd", "Alimentação"],
  ["rappi", "Alimentação"],
  // Intermediador de pagamento: o nome "mercado" não diz o que foi comprado.
  ["mercado pago", "Outros"],
  ["mercado", "Alimentação"],
  ["alimentos", "Alimentação"],
  ["supermerc", "Alimentação"],
  ["atacad", "Alimentação"],
  ["carrefour", "Alimentação"],
  ["assai", "Alimentação"],
  ["pao de acucar", "Alimentação"],
  ["padaria", "Alimentação"],
  ["restaurante", "Alimentação"],
  ["lanchonete", "Alimentação"],
  ["pizzaria", "Alimentação"],
  ["hamburg", "Alimentação"],
  ["burger", "Alimentação"],
  ["mc donalds", "Alimentação"],
  ["mcdonalds", "Alimentação"],
  ["acai", "Alimentação"],
  ["cafeteria", "Alimentação"],
  ["hortifruti", "Alimentação"],
  ["acougue", "Alimentação"],
  // Bradesco corta o nome da loja: "SUPER CUMBUCO", "SUPER FRANGOLANDIA".
  ["super ", "Alimentação"],
  ["mercadinho", "Alimentação"],
  ["frango", "Alimentação"],
  ["churrasc", "Alimentação"],
  ["espetim", "Alimentação"],
  ["espetinho", "Alimentação"],
  ["sushi", "Alimentação"],
  ["sushy", "Alimentação"],
  ["sanduich", "Alimentação"],
  ["picanha", "Alimentação"],
  ["grill", "Alimentação"],
  ["tempero", "Alimentação"],
  ["delicias", "Alimentação"],
  ["coffe", "Alimentação"],
  ["cafe", "Alimentação"],
  ["lanches", "Alimentação"],
  ["sorvete", "Alimentação"],
  // Saúde
  ["farmacia", "Saúde"],
  ["drogaria", "Saúde"],
  ["drogasil", "Saúde"],
  ["pague menos", "Saúde"],
  ["raia", "Saúde"],
  ["laboratorio", "Saúde"],
  ["clinica", "Saúde"],
  ["dentista", "Saúde"],
  ["pharma", "Saúde"],
  ["farma", "Saúde"],
  // Plano saúde
  ["unimed", "Plano saúde"],
  ["hapvida", "Plano saúde"],
  ["amil", "Plano saúde"],
  ["bradesco saude", "Plano saúde"],
  ["sulamerica", "Plano saúde"],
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
  ["sabesp", "Água"],
  ["embasa", "Água"],
  ["compesa", "Água"],
  ["cagece", "Água"],
  ["caesb", "Água"],
  ["sanepar", "Água"],
  ["saneamento", "Água"],
  ["comgas", "Gás"],
  ["ultragaz", "Gás"],
  ["supergasbras", "Gás"],
  ["copagaz", "Gás"],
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
  ["booking", "Lazer"],
];

const INCOME_RULES: [string, IncomeSource][] = [
  ["salario", "Salário"],
  ["folha", "Salário"],
  ["pagamento de salario", "Salário"],
  ["remuneracao", "Salário"],
  ["pro labore", "Salário"],
  ["prolabore", "Salário"],
  ["rendimento", "Investimentos"],
  ["dividendo", "Investimentos"],
  ["juros", "Investimentos"],
  ["resgate", "Investimentos"],
  ["cashback", "Bônus"],
  ["bonus", "Bônus"],
  ["freela", "Freelancer"],
  ["nota fiscal", "Freelancer"],
];

function isExpenseCategory(value: string): value is ExpenseCategory {
  return (EXPENSE_CATEGORIES as readonly string[]).includes(value);
}

export function toExpenseCategory(value: string): ExpenseCategory {
  return isExpenseCategory(value) ? value : "Outros";
}

/**
 * Sugere categoria de gasto: regras do usuário primeiro (mais específicas
 * ganham), depois as regras padrão. Retorna null quando não reconhece.
 */
/**
 * Palavra-chave curta (até 4 letras, como "amil" ou "uber") só vale como palavra
 * inteira: "Camila" não é Amil. As mais longas valem como trecho ("ifood" em "ifd*ifood").
 */
function contemPalavra(texto: string, chave: string): boolean {
  // Chave com espaço no fim ("bar ", "estac ") quer dizer palavra inteira: "Bar Ltda", não "Barbearia".
  const limpa = chave.trim();
  if (limpa.length > 4 && limpa === chave) return texto.includes(chave);
  return new RegExp(`(^|[^a-z0-9])${limpa.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`).test(texto);
}

export function suggestCategory(description: string, userRules: CategoryRule[]): ExpenseCategory | null {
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

export function suggestDefaultCategory(merchant: string): ExpenseCategory | null {
  return suggestCategory(merchant, []);
}

export function suggestIncomeSource(description: string): IncomeSource {
  const normalized = normalizeText(description);
  for (const [keyword, source] of INCOME_RULES) {
    if (normalized.includes(keyword)) return source;
  }
  return "Outros";
}

/** Marcações típicas de movimentações internas (não são gasto nem renda). */
export function looksLikeInternalTransfer(description: string): boolean {
  const normalized = normalizeText(description);
  return [
    "aplicacao rdb",
    "aplicacao cdb",
    "aplicacao em fundo",
    "resgate rdb",
    "resgate cdb",
    "transferencia entre contas",
    "transf entre contas",
    "pagamento de fatura",
    "pagamento fatura",
    "pgto fatura",
  ].some((keyword) => normalized.includes(keyword));
}
