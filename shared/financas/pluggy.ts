import { z } from "zod";

const ORIGEM = "https://api.pluggy.ai";
const LIMITE_PAGINAS_TRANSACOES = 20;
const mensagens = {
  AUTENTICACAO: "Falha na autenticação com a Pluggy.",
  CLIENT_SECRET_EXPIRED: "O segredo de cliente da Pluggy expirou.",
  CONSULTA: "A Pluggy não concluiu a consulta.",
  REDE: "Falha de comunicação com a Pluggy.",
  TEMPO_ESGOTADO: "Tempo de resposta da Pluggy esgotado.",
  PARAMETROS_INVALIDOS: "Parâmetros inválidos para a consulta à Pluggy.",
  RESPOSTA_INVALIDA: "Resposta inválida ou incompleta da Pluggy.",
  PAGINACAO_INVALIDA: "Paginação inválida ou inconsistente da Pluggy.",
  LIMITE_PAGINAS: "A consulta de transações excede o limite de 20 páginas.",
} as const;

export class ErroPluggy extends Error {
  constructor(readonly codigo: keyof typeof mensagens) {
    super(mensagens[codigo]);
    this.name = "ErroPluggy";
  }
}

const texto = z.string().refine(valor => valor.trim().length > 0);
const dataCivil = z.iso.date();
const data = z.union([dataCivil, z.iso.datetime({ offset: true, local: true })]);
const numeroOpcional = z.number().nullish();
const textoOpcional = z.string().nullish();

// Somente códigos conhecidos e mensagens locais podem chegar ao histórico do vínculo.
const errosDoItem = new Map([
  ["USER_AUTHORIZATION_EXPIRED", "A autorização bancária expirou."],
  ["USER_AUTHORIZATION_NOT_GRANTED", "A autorização bancária não foi concedida."],
  ["INVALID_CREDENTIALS", "A instituição recusou as credenciais da conexão."],
  ["ACCOUNT_LOCKED", "A instituição bloqueou a conta."],
  ["ACCOUNT_NEEDS_ACTION", "A conexão exige uma ação na instituição."],
  ["SITE_NOT_AVAILABLE", "A instituição está indisponível."],
  ["CONNECTION_ERROR", "Falha na conexão com a instituição."],
]);
const erroDoItem = z.object({ code: texto, message: textoOpcional }).transform(({ code }) => {
  const message = errosDoItem.get(code);
  return message ? { code, message } : { code: "ERRO_ITEM", message: "A instituição informou um erro na conexão." };
});

const esquemaItem = z.object({
  id: texto,
  status: texto.nullish(),
  executionStatus: texto.nullish(),
  consentExpiresAt: data.nullish(),
  lastUpdatedAt: data.nullish(),
  error: erroDoItem.nullish(),
  connector: z.object({ name: texto }).nullish(),
});
const esquemaConta = z.object({
  id: texto,
  itemId: texto.optional(),
  type: z.enum(["BANK", "CREDIT"]),
  subtype: textoOpcional,
  name: texto,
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
    brand: textoOpcional,
  }).nullish(),
});
const participante = z.object({
  name: textoOpcional,
  documentNumber: z.object({ value: textoOpcional }).nullish(),
}).nullish();
const esquemaTransacao = z.object({
  id: texto,
  accountId: texto,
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
    paymentMethod: textoOpcional,
  }).nullish(),
  creditCardMetadata: z.object({
    installmentNumber: z.int().nonnegative().nullish(),
    totalInstallments: z.int().nonnegative().nullish(),
    totalAmount: numeroOpcional,
    purchaseDate: data.nullish(),
    billId: textoOpcional,
  }).nullish(),
  merchant: z.object({ name: textoOpcional, businessName: textoOpcional }).nullish(),
});
const esquemaInvestimento = z.object({
  id: texto,
  itemId: texto.optional(),
  name: texto,
  type: texto,
  balance: numeroOpcional,
  amount: numeroOpcional,
  status: textoOpcional,
});
const esquemaFatura = z.object({
  id: texto,
  accountId: texto.optional(),
  dueDate: data,
  billClosingDate: data.nullish(),
  closeDate: data.nullish(),
  totalAmount: z.number(),
  minimumPaymentAmount: numeroOpcional,
}).transform(({ billClosingDate, ...fatura }) =>
  billClosingDate === undefined ? fatura : { ...fatura, closeDate: billClosingDate ?? fatura.closeDate ?? null }
);

export type PluggyItem = z.infer<typeof esquemaItem>;
export type PluggyConta = z.infer<typeof esquemaConta>;
export type PluggyTransacao = z.infer<typeof esquemaTransacao>;
export type PluggyInvestimento = z.infer<typeof esquemaInvestimento>;
export type PluggyFatura = z.infer<typeof esquemaFatura>;
export interface ClientePluggy {
  item(id: string): Promise<PluggyItem>;
  contas(itemId: string): Promise<PluggyConta[]>;
  transacoes(accountId: string, de: string, ate: string): Promise<PluggyTransacao[]>;
  investimentos(itemId: string): Promise<PluggyInvestimento[]>;
  faturas(accountId: string): Promise<PluggyFatura[]>;
}

function validar<T>(esquema: z.ZodType<T>, dados: unknown): T {
  const leitura = esquema.safeParse(dados);
  if (!leitura.success) throw new ErroPluggy("RESPOSTA_INVALIDA");
  return leitura.data;
}

const esquemaChave = z.object({ apiKey: z.string().regex(/^[!-~]+$/) });
const erroAutenticacao = z.object({ codeDescription: z.literal("CLIENT_SECRET_EXPIRED") });
const paginaTransacoes = z.object({ results: esquemaTransacao.array(), next: texto.nullable() });
const contagem = z.int().nonnegative();
const metadadosPagina = z.object({
  page: z.int().positive().optional(),
  totalPages: contagem.optional(),
  total: contagem.optional(),
  next: z.null().optional(),
});

type Registro = { id: string; accountId?: string; itemId?: string };
type Filtro = "accountId" | "itemId";

function adicionar<T extends Registro>(
  recebidos: T[], acumulados: T[], ids: Set<string>, filtro: Filtro, esperado: string
) {
  for (const registro of recebidos) {
    if (ids.has(registro.id) || (registro[filtro] !== undefined && registro[filtro] !== esperado)) {
      throw new ErroPluggy("RESPOSTA_INVALIDA");
    }
    ids.add(registro.id);
    acumulados.push(registro);
  }
}

function urlFiltrada(caminho: string, filtro: Filtro, id: string): URL {
  if (!texto.safeParse(id).success) throw new ErroPluggy("PARAMETROS_INVALIDOS");
  const url = new URL(caminho, ORIGEM);
  url.searchParams.set(filtro, id);
  return url;
}

function proximaPorCursor(inicial: URL, consulta: string, visitados: Set<string>): URL {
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
  // Só o cursor opaco varia. A origem, o recurso, a conta e a janela vêm da primeira consulta.
  const proxima = new URL(inicial);
  proxima.searchParams.set("after", cursores[0]);
  visitados.add(cursores[0]);
  return proxima;
}

type OpcoesPluggy = { clientId: string; clientSecret: string; fetch?: typeof globalThis.fetch };

export function criarPluggy({ clientId, clientSecret, fetch: enviar = globalThis.fetch }: OpcoesPluggy): ClientePluggy {
  let sessao: Promise<string> | undefined;

  async function chamar(url: URL, opcoes: RequestInit) {
    const sinal = AbortSignal.timeout(20_000);
    let resposta: Response;
    try {
      resposta = await enviar(url, { ...opcoes, signal: sinal, redirect: "error" });
    } catch {
      throw new ErroPluggy(sinal.aborted ? "TEMPO_ESGOTADO" : "REDE");
    }
    const autenticando = url.pathname === "/auth";
    let dados: unknown;
    if (resposta.status === 200 || (autenticando && [201, 401].includes(resposta.status))) {
      try {
        dados = await resposta.json();
      } catch {
        if (sinal.aborted) throw new ErroPluggy("TEMPO_ESGOTADO");
        if (resposta.status !== 401) throw new ErroPluggy("RESPOSTA_INVALIDA");
      }
    } else {
      await resposta.body?.cancel().catch(() => {});
    }
    return { status: resposta.status, dados };
  }

  async function autenticar(): Promise<string> {
    if (!clientId.trim() || !clientSecret.trim()) throw new ErroPluggy("AUTENTICACAO");
    const { status, dados } = await chamar(new URL("/auth", ORIGEM), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ clientId, clientSecret }),
    });
    if (status === 401 && erroAutenticacao.safeParse(dados).success) throw new ErroPluggy("CLIENT_SECRET_EXPIRED");
    if (status !== 200 && status !== 201) throw new ErroPluggy("AUTENTICACAO");
    return validar(esquemaChave, dados).apiKey;
  }

  async function consultar(url: URL, repetir = true): Promise<Awaited<ReturnType<typeof chamar>>> {
    sessao ??= autenticar().catch((erro: unknown) => {
      sessao = undefined;
      throw erro;
    });
    const usada = sessao;
    const resposta = await chamar(url, { method: "GET", headers: { "X-API-KEY": await usada } });
    if (resposta.status === 401) {
      // Uma resposta atrasada da chave antiga não invalida a autenticação mais recente.
      if (sessao === usada) sessao = undefined;
      if (repetir) return consultar(url, false);
    }
    return resposta;
  }

  function exigirSucesso(status: number) {
    if (status === 401) throw new ErroPluggy("AUTENTICACAO");
    if (status !== 200) throw new ErroPluggy("CONSULTA");
  }

  async function listar<T extends Registro>(
    caminho: "/accounts" | "/investments" | "/bills", filtro: Filtro, id: string, esquema: z.ZodType<T>
  ): Promise<T[]> {
    const url = urlFiltrada(caminho, filtro, id);
    const esquemaPagina = metadadosPagina.extend({ results: esquema.array() });
    const acumulados: T[] = [];
    const ids = new Set<string>();
    let paginasPrevistas: number | undefined;
    let totalPrevisto: number | undefined;
    for (let numero = 1; ; numero++) {
      if (numero > 1) url.searchParams.set("page", String(numero));
      const { status, dados } = await consultar(url);
      if (caminho === "/bills" && status >= 400 && status < 500) return [];
      exigirSucesso(status);
      const pagina = validar(esquemaPagina, dados);
      if (
        (pagina.page !== undefined && pagina.page !== numero) ||
        (pagina.totalPages === undefined && (pagina.page !== undefined || pagina.total !== undefined)) ||
        (paginasPrevistas !== undefined && pagina.totalPages !== paginasPrevistas) ||
        (totalPrevisto !== undefined && pagina.total !== totalPrevisto) ||
        (pagina.totalPages === 0 && pagina.results.length > 0) ||
        ((pagina.totalPages ?? 1) > 1 && !pagina.results.length)
      ) throw new ErroPluggy("PAGINACAO_INVALIDA");
      paginasPrevistas = pagina.totalPages;
      totalPrevisto = pagina.total;
      adicionar(pagina.results, acumulados, ids, filtro, id);
      if (numero >= (paginasPrevistas ?? 1)) {
        if (totalPrevisto !== undefined && totalPrevisto !== acumulados.length) throw new ErroPluggy("PAGINACAO_INVALIDA");
        return acumulados;
      }
    }
  }

  return {
    async item(id) {
      if (!texto.safeParse(id).success || !id.isWellFormed() || id === "." || id === "..") {
        throw new ErroPluggy("PARAMETROS_INVALIDOS");
      }
      const { status, dados } = await consultar(new URL("/items/" + encodeURIComponent(id), ORIGEM));
      exigirSucesso(status);
      const item = validar(esquemaItem, dados);
      if (item.id !== id) throw new ErroPluggy("RESPOSTA_INVALIDA");
      return item;
    },
    contas: itemId => listar("/accounts", "itemId", itemId, esquemaConta),
    investimentos: itemId => listar("/investments", "itemId", itemId, esquemaInvestimento),
    faturas: accountId => listar("/bills", "accountId", accountId, esquemaFatura),
    async transacoes(accountId, de, ate) {
      if (!dataCivil.safeParse(de).success || !dataCivil.safeParse(ate).success || de > ate) {
        throw new ErroPluggy("PARAMETROS_INVALIDOS");
      }
      const inicial = urlFiltrada("/v2/transactions", "accountId", accountId);
      inicial.searchParams.set("dateFrom", de);
      inicial.searchParams.set("dateTo", ate);
      let url = inicial;
      const acumuladas: PluggyTransacao[] = [];
      const ids = new Set<string>();
      const cursores = new Set<string>();
      for (let numero = 1; ; numero++) {
        const { status, dados } = await consultar(url);
        exigirSucesso(status);
        const pagina = validar(paginaTransacoes, dados);
        adicionar(pagina.results, acumuladas, ids, "accountId", accountId);
        if (pagina.next === null) return acumuladas;
        if (numero === LIMITE_PAGINAS_TRANSACOES) throw new ErroPluggy("LIMITE_PAGINAS");
        url = proximaPorCursor(inicial, pagina.next, cursores);
      }
    },
  };
}
