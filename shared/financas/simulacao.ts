import { getCardDate, type WalletCard } from "./wallet.ts";

type Conta = {
  id: string;
  type: string;
  name: string;
  balance: number;
  bill_due_date: string | null;
};
export type PagamentoPrevisto = {
  id: string;
  nome: string;
  data: string | null;
  valor: number;
};

export function pagamentosPrevistos(
  contas: Conta[],
  cards: WalletCard[],
  hoje: string
): PagamentoPrevisto[] {
  const itens: PagamentoPrevisto[] = contas
    .filter(c => c.type === "CREDIT" && c.balance > 0)
    .map(c => ({
      id: "fatura:" + c.id,
      nome: "Fatura · " + c.name,
      data: c.bill_due_date,
      valor: c.balance,
    }));
  for (const card of cards) {
    if ((card.kind ?? "normal") !== "normal" || card.amount <= 0) continue;
    // Compras importadas já compõem o saldo da conta ou a fatura do cartão.
    if (card.source && card.source !== "manual" && card.source !== "recurring")
      continue;
    const data = card.dueDate ?? getCardDate(card);
    const dividaAVencer = card.column === "debt" && data >= hoje;
    const despesaAgendada = card.column === "expense" && data > hoje;
    if (!dividaAVencer && !despesaAgendada) continue;
    itens.push({
      id: "conta:" + card.id,
      nome: card.title,
      data,
      valor: card.amount,
    });
  }
  return itens.sort(
    (a, b) =>
      (a.data ?? "9999").localeCompare(b.data ?? "9999") ||
      a.nome.localeCompare(b.nome)
  );
}

export function valorAvulso(texto: string): number | null {
  const valor = texto.trim();
  if (!valor) return 0;
  if (!/^(?:\d+|\d{1,3}(?:\.\d{3})+)(?:,\d{1,2})?$/.test(valor)) return null;
  const centavos = Math.round(
    Number(valor.replaceAll(".", "").replace(",", ".")) * 100
  );
  return Number.isSafeInteger(centavos) ? centavos / 100 : null;
}

export function simularSaldo(saldo: number, valores: number[]) {
  const total = valores.reduce(
    (soma, valor) => soma + Math.round(valor * 100),
    0
  );
  return {
    pagamentos: total / 100,
    restante: (Math.round(saldo * 100) - total) / 100,
  };
}
