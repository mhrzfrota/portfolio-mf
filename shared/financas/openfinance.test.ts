import { describe, expect, it } from "vitest";
import {
  chaveLoja,
  classificar,
  conciliarApplePay,
  dataFortaleza,
  deduplicarRenovacao,
  janelaRemocoes,
  paraLinhas,
  type ExistenteOF,
  type LinhaOpenFinance,
} from "./openfinance.ts";
import type { PluggyConta, PluggyTransacao } from "./pluggy.ts";

const op = (...ids: string[]) => ({ contasConhecidas: new Set(["acc-cartao", "acc-corrente", "acc-outra", "acc-novo", ...ids]) });

// Dados fictícios: o repositório é público.
const DOC = "00000000000";
const corrente: PluggyConta = { id: "acc-corrente", type: "BANK", subtype: "CHECKING_ACCOUNT", name: "Conta Exemplo", number: "0001234-5", balance: 1500, taxNumber: DOC };
const outra: PluggyConta = { id: "acc-outra", type: "BANK", subtype: "CHECKING_ACCOUNT", name: "Banco Dois", balance: 300, taxNumber: DOC };
const cartao: PluggyConta = { id: "acc-cartao", type: "CREDIT", subtype: "CREDIT_CARD", name: "Cartão Exemplo", balance: 820, taxNumber: DOC };
const contas = [corrente, outra, cartao];
const link = { id: "link-1", user_id: "11111111-1111-4111-8111-111111111111", vault: "personal" as const, bank_name: "Banco Exemplo" };

let seq = 0;
function tx(conta: PluggyConta, type: "DEBIT" | "CREDIT", amount: number, description: string, extra: Partial<PluggyTransacao> = {}): PluggyTransacao {
  seq += 1;
  return { id: `tx-${seq}`, accountId: conta.id, description, amount, date: "2026-11-20T15:00:00.000Z", type, status: "POSTED", ...extra };
}
const ctx = (todas: PluggyTransacao[] = []) => ({ contas, todas, regras: [] });

describe("classificar", () => {
  it("PIX para mim mesmo pelo documento não é gasto", () => {
    const pix = tx(corrente, "DEBIT", -200, "PIX enviado", {
      paymentData: { receiver: { documentNumber: { value: "000.000.000-00" } } },
    });
    expect(classificar(pix, corrente, ctx()).kind).toBe("transfer");
  });

  it("PIX sem documento vira transferência quando o par entra noutra conta do dono", () => {
    const saiu = tx(corrente, "DEBIT", -150, "Pix enviado");
    const entrou = tx(outra, "CREDIT", 150, "Pix recebido", { date: "2026-11-21T10:00:00.000Z" });
    expect(classificar(saiu, corrente, ctx([saiu, entrou])).kind).toBe("transfer");
    expect(classificar(entrou, outra, ctx([saiu, entrou])).kind).toBe("transfer");
  });

  it("PIX para outra pessoa é gasto normal", () => {
    const pix = tx(corrente, "DEBIT", -80, "Pix enviado Fulano", {
      paymentData: { receiver: { documentNumber: { value: "999.999.999-99" } } },
    });
    expect(classificar(pix, corrente, ctx([pix]))).toMatchObject({ kind: "normal", column: "expense", category: "Outros" });
  });

  it("pagamento de fatura nos dois lados", () => {
    const naConta = tx(corrente, "DEBIT", -820, "Débito automático");
    const noCartao = tx(cartao, "CREDIT", -820, "Pagamento recebido", { date: "2026-11-21T12:00:00.000Z" });
    expect(classificar(noCartao, cartao, ctx()).kind).toBe("card_payment");
    expect(classificar(naConta, corrente, ctx([naConta, noCartao])).kind).toBe("card_payment");
    expect(classificar(tx(corrente, "DEBIT", -300, "PAG FATURA CARTAO"), corrente, ctx()).kind).toBe("card_payment");
  });

  it("caixinha, cofrinho e CDB são guardado; rendimento é renda", () => {
    expect(classificar(tx(corrente, "DEBIT", -500, "Aplicação Caixinha"), corrente, ctx())).toMatchObject({ kind: "investment", column: "expense" });
    expect(classificar(tx(corrente, "CREDIT", 100, "Resgate cofrinho"), corrente, ctx())).toMatchObject({ kind: "investment", column: "income" });
    expect(classificar(tx(corrente, "DEBIT", -1000, "APLICACAO CDB"), corrente, ctx()).kind).toBe("investment");
    expect(classificar(tx(corrente, "CREDIT", 3.2, "Rendimento"), corrente, ctx())).toMatchObject({ kind: "normal", incomeSource: "Investimentos" });
  });

  it("estorno no cartão abate do gasto", () => {
    expect(classificar(tx(cartao, "CREDIT", -45, "Estorno Loja Exemplo"), cartao, ctx())).toMatchObject({ kind: "refund", column: "income" });
  });

  it("gasto usa as regras do dono antes da categoria da Pluggy", () => {
    const compra = tx(cartao, "DEBIT", 32, "IFD*IFOOD", { category: "Shopping" });
    expect(classificar(compra, cartao, ctx()).category).toBe("Alimentação");
    const regra = { contas, todas: [], regras: [{ keyword: "loja exemplo", category: "Lazer" as const }] };
    expect(classificar(tx(cartao, "DEBIT", 10, "LOJA EXEMPLO 123"), cartao, regra).category).toBe("Lazer");
    expect(classificar(tx(cartao, "DEBIT", 10, "MERCADO XYZ", { category: "Supermercados" }), cartao, ctx()).category).toBe("Alimentação");
  });

  it("salário entra como Salário", () => {
    expect(classificar(tx(corrente, "CREDIT", 5000, "Crédito salário empresa"), corrente, ctx())).toMatchObject({ kind: "normal", incomeSource: "Salário" });
  });
});

describe("paraLinhas", () => {
  it("monta a linha com fitid, data de Fortaleza, parcela e só os 4 campos do banco", () => {
    const parcela = tx(cartao, "DEBIT", 99.9, "LOJA EXEMPLO", {
      date: "2026-11-29T01:30:00.000Z",
      status: "PENDING",
      creditCardMetadata: { installmentNumber: 3, totalInstallments: 10, purchaseDate: "2026-09-01T12:00:00.000Z" },
    });
    const [linha] = paraLinhas([parcela], contas, link, []);
    expect(linha).toMatchObject({
      id: `of-${parcela.id}`, fitid: `of:${parcela.id}`, source: "openfinance", kind: "normal", column_id: "expense",
      title: "LOJA EXEMPLO (3/10)", amount: 99.9, occurred_at: "2026-11-28", pending: true,
      bank_account_id: "acc-cartao", card_label: "Cartão Exemplo", merchant_key: "loja exemplo", vault: "personal", tipoConta: "CREDIT",
    });
  });

  it("compra à vista no cartão usa a data da compra", () => {
    const compra = tx(cartao, "DEBIT", 20, "Padaria", { date: "2026-11-25T03:00:00.000Z", creditCardMetadata: { purchaseDate: "2026-11-22T15:00:00.000Z" } });
    expect(paraLinhas([compra], contas, link, [])[0].occurred_at).toBe("2026-11-22");
  });

  it("ignora valor zero", () => {
    expect(paraLinhas([tx(corrente, "DEBIT", 0, "Tarifa zerada")], contas, link, [])).toEqual([]);
  });
});

describe("datas e chave da loja", () => {
  it("converte para Fortaleza e mantém data civil", () => {
    expect(dataFortaleza("2026-11-29T01:30:00Z")).toBe("2026-11-28");
    expect(dataFortaleza("2026-11-29")).toBe("2026-11-29");
  });
  it("chave igual à da captura", () => {
    expect(chaveLoja("Padaria São João 123")).toBe("padaria sao joao");
    expect(chaveLoja("123 456")).toBeNull();
  });
});

function linha(extra: Partial<LinhaOpenFinance>): LinhaOpenFinance {
  return {
    id: "of-n1", user_id: link.user_id, fitid: "of:n1", source: "openfinance", kind: "normal", column_id: "expense",
    title: "Padaria", amount: 25, occurred_at: "2026-11-20", category: "Alimentação", income_source: null, vault: "personal",
    pending: false, bank_account_id: "acc-cartao", card_label: "Cartão Exemplo", merchant_key: "padaria", tipoConta: "CREDIT", ...extra,
  };
}
function existente(extra: Partial<ExistenteOF>): ExistenteOF {
  return {
    id: "ap-1", source: "apple_pay", fitid: null, bank_account_id: null, card_label: null, merchant_key: "padaria",
    occurred_at: "2026-11-20", amount: 25, created_at: "2026-11-20T12:00:00Z", updated_at: "2026-11-20T12:00:00Z",
    column_id: "expense", kind: "normal", ...extra,
  };
}

describe("conciliarApplePay", () => {
  it("o card do Apple Pay ganha o fitid em vez de duplicar", () => {
    const r = conciliarApplePay([linha({})], [existente({ occurred_at: "2026-11-19" })], op());
    expect(r).toEqual({ inserir: [], atualizar: [{ id: "ap-1", fitid: "of:n1" }] });
  });

  it("dois cards de mesmo valor: cada um usado uma vez, o mais próximo primeiro", () => {
    const r = conciliarApplePay(
      [linha({ fitid: "of:a", occurred_at: "2026-11-20" }), linha({ fitid: "of:b", occurred_at: "2026-11-21" }), linha({ fitid: "of:c", occurred_at: "2026-11-21" })],
      [existente({ id: "ap-1", occurred_at: "2026-11-21" }), existente({ id: "ap-2", occurred_at: "2026-11-20" })],
      op()
    );
    expect(r.atualizar).toEqual([{ id: "ap-2", fitid: "of:a" }, { id: "ap-1", fitid: "of:b" }]);
    expect(r.inserir.map((l) => l.fitid)).toEqual(["of:c"]);
  });

  it("não concilia conta corrente, valor diferente nem mais de 1 dia", () => {
    const r = conciliarApplePay(
      [linha({ fitid: "of:a", tipoConta: "BANK" }), linha({ fitid: "of:b", amount: 26 }), linha({ fitid: "of:c", occurred_at: "2026-11-23" })],
      [existente({})],
      op()
    );
    expect(r.atualizar).toEqual([]);
    expect(r.inserir).toHaveLength(3);
  });
});

describe("deduplicarRenovacao", () => {
  it("id novo da mesma compra reaproveita o card antigo", () => {
    // Renovação: a conta antiga sumiu (não está entre as conhecidas) e o cartão tem o mesmo nome.
    const antigo = existente({ id: "of-velho", source: "openfinance", fitid: "of:velho", bank_account_id: "acc-antiga", card_label: "Cartão Exemplo" });
    const r = deduplicarRenovacao([linha({ bank_account_id: "acc-novo" })], [antigo], op());
    expect(r).toEqual({ inserir: [], atualizar: [{ id: "of-velho", fitid: "of:n1" }] });
  });

  it("loja diferente no mesmo dia e valor não junta", () => {
    const antigo = existente({ id: "of-velho", source: "openfinance", fitid: "of:velho", bank_account_id: "acc-cartao", merchant_key: "farmacia" });
    expect(deduplicarRenovacao([linha({})], [antigo], op()).inserir).toHaveLength(1);
  });

  it("não toma o card de outro banco ativo (mesmo que ele tenha falhado nesta rodada)", () => {
    const deOutroBanco = existente({ id: "of-a", source: "openfinance", fitid: "of:a", bank_account_id: "acc-outra", card_label: "Conta Corrente" });
    const r = deduplicarRenovacao([linha({ bank_account_id: "acc-corrente", card_label: "Conta Corrente" })], [deOutroBanco], op());
    expect(r.atualizar).toEqual([]);
  });
});

describe("janelaRemocoes", () => {
  const base = existente({ source: "openfinance", fitid: "of:sumiu", bank_account_id: "acc-cartao", id: "of-sumiu", updated_at: "2026-11-22T09:00:00Z" });
  it("remove o que sumiu da Pluggy dentro da janela", () => {
    expect(janelaRemocoes([base], new Set(["of:outro"]), "acc-cartao", "2026-11-01", "2026-11-30")).toEqual(["of-sumiu"]);
  });
  it("não remove o que o dono editou, outra origem, outra conta ou fora da janela", () => {
    const casos = [
      { ...base, owner_edited_at: "2026-11-21T09:00:00Z" },
      { ...base, source: "apple_pay" },
      { ...base, bank_account_id: "acc-corrente" },
      { ...base, occurred_at: "2026-10-01" },
    ];
    expect(janelaRemocoes(casos, new Set(), "acc-cartao", "2026-11-01", "2026-11-30")).toEqual([]);
  });
});

describe("achados da revisão", () => {
  it("dois PIX de mesmo valor para terceiros não viram transferência", () => {
    const a = tx(corrente, "DEBIT", -50, "Pix enviado", { paymentData: { receiver: { documentNumber: { value: "111.111.111-11" } } } });
    const b = tx(outra, "CREDIT", 50, "Pix recebido", { paymentData: { payer: { documentNumber: { value: "222.222.222-22" } } } });
    expect(classificar(a, corrente, ctx([a, b])).kind).toBe("normal");
    expect(classificar(b, outra, ctx([a, b])).kind).toBe("normal");
  });

  it("par de PIX é um para um", () => {
    const s1 = tx(corrente, "DEBIT", -50, "Pix enviado");
    const s2 = tx(corrente, "DEBIT", -50, "Pix enviado");
    const e1 = tx(outra, "CREDIT", 50, "Pix recebido");
    const linhas = paraLinhas([s1, s2, e1], contas, link, []);
    expect(linhas.map((l) => l.kind).sort()).toEqual(["normal", "transfer", "transfer"]);
  });

  it("pagamento de fatura pelo operationType, mesmo com descrição genérica", () => {
    const noCartao = tx(cartao, "CREDIT", -400, "Débito automático", { operationType: "PAGAMENTO_FATURA" });
    expect(classificar(noCartao, cartao, ctx()).kind).toBe("card_payment");
  });

  it("sigla só vale como palavra inteira", () => {
    expect(classificar(tx(corrente, "DEBIT", -90, "Supermercado Alcântara"), corrente, ctx()).kind).toBe("normal");
    expect(classificar(tx(corrente, "DEBIT", -90, "Aplicação LCA"), corrente, ctx()).kind).toBe("investment");
  });

  it("Apple Pay: só no mesmo cofre e, entre candidatos, a loja parecida primeiro", () => {
    const trabalho = conciliarApplePay([linha({ merchant_key: "farmacia" })], [existente({ vault: "work" })], op());
    expect(trabalho.atualizar).toEqual([]);
    const r = conciliarApplePay(
      [linha({ merchant_key: "drogaria pague menos" })],
      [existente({ id: "ap-padaria", merchant_key: "padaria" }), existente({ id: "ap-farmacia", merchant_key: "pague menos" })],
      op()
    );
    expect(r.atualizar).toEqual([{ id: "ap-farmacia", fitid: "of:n1" }]);
  });

  it("renovação: captura já conciliada com conta que sumiu não duplica", () => {
    const conciliada = existente({ id: "ap-1", fitid: "of:velho", bank_account_id: "acc-antiga" });
    expect(conciliarApplePay([linha({})], [conciliada], op()).atualizar).toEqual([{ id: "ap-1", fitid: "of:n1" }]);
    // Captura conciliada com outra conta ainda ativa: não mexe.
    const ativa = existente({ id: "ap-2", fitid: "of:outro", bank_account_id: "acc-corrente" });
    expect(conciliarApplePay([linha({})], [ativa], op()).atualizar).toEqual([]);
  });
});

describe("segunda revisão", () => {
  it("boleto de fatura com CNPJ do emissor é pagamento de fatura; 'entre contas' para terceiro não é transferência", () => {
    const boleto = tx(corrente, "DEBIT", -400, "Pagamento de boleto", { paymentData: { receiver: { documentNumber: { value: "00.000.000/0001-00" } } } });
    const noCartao = tx(cartao, "CREDIT", -400, "Pagamento recebido");
    expect(classificar(boleto, corrente, ctx([boleto, noCartao])).kind).toBe("card_payment");
    const pix = tx(corrente, "DEBIT", -70, "Transferência entre contas", { paymentData: { receiver: { documentNumber: { value: "333.333.333-33" } } } });
    expect(classificar(pix, corrente, ctx([pix])).kind).toBe("normal");
  });

  it("transferência confirmada não volta a ser renda quando a outra ponta sai da janela", async () => {
    const { manterTipoConfirmado } = await import("./openfinance.ts");
    const r = manterTipoConfirmado(
      [linha({ fitid: "of:credito", kind: "normal", column_id: "income" })],
      [existente({ source: "openfinance", fitid: "of:credito", kind: "transfer" })]
    );
    expect(r[0].kind).toBe("transfer");
  });

  it("FITID recriado na mesma conta reaproveita a captura já conciliada", () => {
    const conciliada = existente({ id: "ap-1", fitid: "of:antigo", bank_account_id: "acc-cartao" });
    expect(conciliarApplePay([linha({})], [conciliada], op()).atualizar).toEqual([{ id: "ap-1", fitid: "of:n1" }]);
  });

  it("no lote, a loja parecida reserva a captura antes do mais próximo", () => {
    const r = conciliarApplePay(
      [linha({ fitid: "of:farmacia", merchant_key: "farmacia" }), linha({ fitid: "of:padaria", merchant_key: "padaria central" })],
      [existente({ id: "ap-padaria", merchant_key: "padaria" })],
      op()
    );
    expect(r.atualizar).toEqual([{ id: "ap-padaria", fitid: "of:padaria" }]);
    expect(r.inserir.map((l) => l.fitid)).toEqual(["of:farmacia"]);
  });

  it("captura que chega depois da importação herda o fitid e o card do banco sai", async () => {
    const { capturasTardias } = await import("./openfinance.ts");
    const r = capturasTardias(
      [linha({ fitid: "of:x" })],
      [existente({ id: "of-x", source: "openfinance", fitid: "of:x", bank_account_id: "acc-cartao" }), existente({ id: "ap-tarde" })]
    );
    expect(r).toEqual({ atualizar: [{ id: "ap-tarde", fitid: "of:x" }], remover: ["of-x"] });
    const editado = capturasTardias(
      [linha({ fitid: "of:x" })],
      [existente({ id: "of-x", source: "openfinance", fitid: "of:x", owner_edited_at: "2026-11-21T00:00:00Z" }), existente({ id: "ap-tarde" })]
    );
    expect(editado.atualizar).toEqual([]);
  });

  it("renovação exige a mesma direção (débito cancelado não vira o crédito novo)", () => {
    const debito = existente({ id: "of-d", source: "openfinance", fitid: "of:d", bank_account_id: "acc-cartao", column_id: "expense" });
    expect(deduplicarRenovacao([linha({ column_id: "income", kind: "refund" })], [debito], op()).atualizar).toEqual([]);
  });
});

describe("título do PIX", () => {
  it("descrição genérica ganha o nome da outra ponta", () => {
    const enviado = tx(corrente, "DEBIT", -30, "PIX enviado", { paymentData: { receiver: { name: "PADARIA DO EXEMPLO LTDA" } } });
    const recebido = tx(corrente, "CREDIT", 80, "PIX recebido", { paymentData: { payer: { name: "Fulana de Exemplo" } } });
    const [a, b] = paraLinhas([enviado, recebido], contas, link, []);
    expect(a.title).toBe("Pix · Padaria do Exemplo Ltda");
    expect(b.title).toBe("Pix · Fulana de Exemplo");
    expect(a.category).toBe("Alimentação");
  });
  it("descrição que já diz algo fica como está", () => {
    const [l] = paraLinhas([tx(corrente, "DEBIT", -30, "Conta de luz", { paymentData: { receiver: { name: "ENERGIA SA" } } })], contas, link, []);
    expect(l.title).toBe("Conta de luz");
  });
});

describe("categorias com dados reais (2026-11-29)", () => {
  it("nome de pessoa não bate com palavra curta, Mercado Pago não é mercado, posto entra como gasolina", () => {
    const linhas = paraLinhas([
      tx(corrente, "DEBIT", -5, "PIX enviado", { paymentData: { receiver: { name: "CAMILA RAMOS DE EXEMPLO" } } }),
      tx(corrente, "DEBIT", -80, "PIX enviado", { paymentData: { receiver: { name: "MERCADO PAGO INSTITUICAO DE PAGAMENTO" } } }),
      tx(corrente, "DEBIT", -30, "PIX enviado", { paymentData: { receiver: { name: "VIA EXEMPLO COMERCIO DE COMBUSTIVEIS LTDA" } } }),
      tx(corrente, "DEBIT", -2100, "PIX enviado", { category: "Digital services" }),
    ], contas, link, []);
    expect(linhas.map((l) => l.category)).toEqual(["Outros", "Outros", "Gasolina", "Outros"]);
  });
  it("descrição bruta entra quando a curta é genérica e não há nome", () => {
    const [l] = paraLinhas([tx(corrente, "DEBIT", -10, "PIX enviado", { descriptionRaw: "PIX ENVIADO PADARIA EXEMPLO" })], contas, link, []);
    expect(l.title).toBe("PIX ENVIADO PADARIA EXEMPLO");
    expect(l.category).toBe("Alimentação");
  });
});

describe("renda de trabalho (2026-11-29)", () => {
  const comDono = { ...corrente, owner: "FULANO DE TAL EXEMPLO" };
  const contasDono = [comDono, outra, cartao];
  it("pagamento da empresa do próprio dono entra como Freelancer", () => {
    const t = tx(comDono, "CREDIT", 2560, "Pix · 00.000.000 Fulano de Tal Exemplo", {
      paymentData: { payer: { name: "00.000.000 FULANO DE TAL EXEMPLO", documentNumber: { value: "00.000.000/0001-00" } } },
    });
    expect(classificar(t, comDono, { contas: contasDono, todas: [t], regras: [] })).toMatchObject({ kind: "normal", incomeSource: "Freelancer" });
  });
  it("entrada de conta própria não conectada é renda; pareada com conta conectada é transferência", () => {
    const entrada = tx(corrente, "CREDIT", 900, "Pix recebido", { paymentData: { payer: { documentNumber: { value: "000.000.000-00" } } } });
    expect(classificar(entrada, corrente, ctx([entrada]))).toMatchObject({ kind: "normal", column: "income", incomeSource: "Freelancer" });
    const saida = tx(outra, "DEBIT", -900, "Pix enviado", { paymentData: { receiver: { documentNumber: { value: "000.000.000-00" } } } });
    expect(classificar(entrada, corrente, ctx([entrada, saida])).kind).toBe("transfer");
    expect(classificar(saida, outra, ctx([entrada, saida])).kind).toBe("transfer");
  });
});
