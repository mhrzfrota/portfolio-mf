import { describe, expect, it } from "vitest";
import { pagamentosPrevistos, simularSaldo, valorAvulso } from "./simulacao";
import type { WalletCard } from "./wallet";

describe("simulação de pagamentos", () => {
  it("usa o vencimento da dívida e exclui compras já importadas e gastos passados", () => {
    const compra: WalletCard = {
      id: "a",
      title: "Compra",
      column: "expense",
      amount: 100,
      occurredAt: "2026-12-02",
      createdAt: "2026-12-02",
    };
    const cards: WalletCard[] = [
      compra,
      { ...compra, id: "aluguel", column: "debt", dueDate: "2026-12-20" },
      {
        ...compra,
        id: "parcela",
        source: "openfinance",
        occurredAt: "2026-12-18",
      },
      { ...compra, id: "pix", kind: "transfer", occurredAt: "2026-12-18" },
    ];
    const contas = [
      {
        id: "cartao",
        name: "Cartão",
        type: "CREDIT",
        balance: 100,
        bill_due_date: "2026-12-15",
      },
    ];
    expect(
      pagamentosPrevistos(contas, cards, "2026-12-12").map(i => i.id)
    ).toEqual(["fatura:cartao", "conta:aluguel"]);
  });
  it("aceita valores em reais e rejeita entradas incompletas ou negativas", () => {
    expect(["", "0,10", "1.234,56"].map(valorAvulso)).toEqual([
      0, 0.1, 1234.56,
    ]);
    for (const texto of ["12,3x", "-50", "12,345"])
      expect(valorAvulso(texto)).toBeNull();
  });
  it("calcula até os centavos, inclusive quando falta saldo", () => {
    expect(simularSaldo(0.3, [0.1, 0.2])).toEqual({
      pagamentos: 0.3,
      restante: 0,
    });
    expect(simularSaldo(100, [95.5, 10])).toEqual({
      pagamentos: 105.5,
      restante: -5.5,
    });
  });
});
