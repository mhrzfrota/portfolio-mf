// Visão geral das Finanças (2026-12-14): quanto o Matheus tem, quanto deve e
// em qual banco está cada parte. Só soma o que os bancos conectados informam;
// as contas a pagar vêm de pagamentosPrevistos (faturas + dívidas e gastos agendados).
import type { PagamentoPrevisto } from "./simulacao.ts";

type Vinculo = { id: string; bank_name: string };
type Conta = {
  link_id: string;
  type: string;
  balance: number;
  bill_due_date: string | null;
};
type Investimento = { link_id: string; balance: number };

export type MarcaBanco = {
  /** cor de fundo do cartão do banco */
  cor: string;
  /** segunda cor do degradê */
  cor2: string;
  /** cor do texto sobre o cartão */
  tinta: string;
  /** cor do trecho do banco na barra de distribuição (legível no fundo escuro) */
  barra: string;
};

const MARCAS: [RegExp, MarcaBanco][] = [
  [/picpay/i, { cor: "#11A65A", cor2: "#21C25E", tinta: "#FFFFFF", barra: "#21C25E" }],
  [/nubank|nu pagamentos/i, { cor: "#6A0BB0", cor2: "#8A19D8", tinta: "#FFFFFF", barra: "#A54BF0" }],
  [/\bc6\b|c6 bank/i, { cor: "#1A1A1A", cor2: "#2E2E2E", tinta: "#F3E7C4", barra: "#D9C08A" }],
  [/bradesco/i, { cor: "#B5082A", cor2: "#E0153F", tinta: "#FFFFFF", barra: "#F0476A" }],
  [/inter\b|banco inter/i, { cor: "#E86A00", cor2: "#FF8A1F", tinta: "#FFFFFF", barra: "#FF8A1F" }],
  [/ita[uú]/i, { cor: "#E36A00", cor2: "#F08A1D", tinta: "#FFFFFF", barra: "#F08A1D" }],
  [/santander/i, { cor: "#C80000", cor2: "#EC1C1C", tinta: "#FFFFFF", barra: "#F04A4A" }],
  [/caixa/i, { cor: "#00539F", cor2: "#0A6CC2", tinta: "#FFFFFF", barra: "#3D8FE0" }],
  [/banco do brasil|\bbb\b/i, { cor: "#F6D500", cor2: "#FFE433", tinta: "#1E2A6E", barra: "#F6D500" }],
  [/mercado pago/i, { cor: "#0099D6", cor2: "#21B4EC", tinta: "#FFFFFF", barra: "#21B4EC" }],
];
const MARCA_PADRAO: MarcaBanco = { cor: "#1C2A6B", cor2: "#2B3FA0", tinta: "#FFFFFF", barra: "#6F86FF" };

export function marcaDoBanco(nome: string): MarcaBanco {
  return MARCAS.find(([re]) => re.test(nome))?.[1] ?? MARCA_PADRAO;
}

export type ResumoBanco = {
  id: string;
  nome: string;
  marca: MarcaBanco;
  /** saldo das contas correntes e poupança */
  emConta: number;
  /** caixinhas, cofrinhos e investimentos */
  guardado: number;
  /** soma das faturas abertas dos cartões */
  fatura: number;
  /** vencimento da fatura mais próxima, se houver */
  vencimento: string | null;
  principal: boolean;
};

const centavos = (n: number) => Math.round(n * 100);
const reais = (c: number) => c / 100;

/** O banco principal é o PicPay; sem ele, o que tem mais dinheiro. */
export function resumirBancos(vinculos: Vinculo[], contas: Conta[], investimentos: Investimento[]): ResumoBanco[] {
  const lista = vinculos.map((v) => {
    const minhas = contas.filter((c) => c.link_id === v.id);
    const emConta = minhas.filter((c) => c.type !== "CREDIT").reduce((s, c) => s + centavos(c.balance), 0);
    const cartoes = minhas.filter((c) => c.type === "CREDIT" && c.balance > 0);
    const fatura = cartoes.reduce((s, c) => s + centavos(c.balance), 0);
    const vencimento = cartoes.map((c) => c.bill_due_date).filter((d): d is string => !!d).sort()[0] ?? null;
    const guardado = investimentos.filter((i) => i.link_id === v.id).reduce((s, i) => s + centavos(i.balance), 0);
    return {
      id: v.id,
      nome: v.bank_name,
      marca: marcaDoBanco(v.bank_name),
      emConta: reais(emConta),
      guardado: reais(guardado),
      fatura: reais(fatura),
      vencimento,
      principal: false,
    };
  });
  const total = (b: ResumoBanco) => b.emConta + b.guardado;
  lista.sort((a, b) => total(b) - total(a) || a.nome.localeCompare(b.nome));
  const picpay = lista.findIndex((b) => /picpay/i.test(b.nome));
  if (picpay > 0) lista.unshift(...lista.splice(picpay, 1));
  if (lista.length) lista[0].principal = true;
  return lista;
}

export type TotaisCarteira = {
  /** em conta + guardado, em todos os bancos */
  tenho: number;
  emConta: number;
  guardado: number;
  /** faturas abertas + contas a pagar lançadas à mão */
  devo: number;
  /** tenho menos devo */
  sobra: number;
};

export function totaisDaCarteira(bancos: ResumoBanco[], aPagar: PagamentoPrevisto[]): TotaisCarteira {
  const emConta = bancos.reduce((s, b) => s + centavos(b.emConta), 0);
  const guardado = bancos.reduce((s, b) => s + centavos(b.guardado), 0);
  const devo = aPagar.reduce((s, p) => s + centavos(p.valor), 0);
  const tenho = emConta + guardado;
  return { tenho: reais(tenho), emConta: reais(emConta), guardado: reais(guardado), devo: reais(devo), sobra: reais(tenho - devo) };
}

/** Fatia de cada banco no dinheiro total (0 a 1). Saldo negativo não ganha fatia. */
export function distribuicao(bancos: ResumoBanco[]): { id: string; fatia: number }[] {
  const valores = bancos.map((b) => ({ id: b.id, v: Math.max(0, b.emConta + b.guardado) }));
  const total = valores.reduce((s, x) => s + x.v, 0);
  return valores.map(({ id, v }) => ({ id, fatia: total > 0 ? v / total : 0 }));
}
