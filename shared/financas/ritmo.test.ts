import { describe, expect, it } from "vitest";
import { calcularPulso } from "./ritmo.ts";
import type { WalletCard } from "./wallet.ts";

type Tipo = "normal" | "transfer" | "card_payment" | "investment" | "refund";
let seq = 0;
function card(
  column: WalletCard["column"],
  amount: number,
  occurredAt: string,
  extra: Partial<WalletCard> & { kind?: Tipo } = {}
): WalletCard & { kind?: Tipo } {
  seq += 1;
  return { id: `c${seq}`, title: `Item ${seq}`, amount, column, occurredAt, createdAt: `${occurredAt}T12:00:00Z`, ...extra };
}

describe("calcularPulso", () => {
  it("conta só gasto e renda de verdade no mês até hoje", () => {
    const p = calcularPulso(
      [
        card("income", 5000, "2026-11-05"),
        card("expense", 100, "2026-11-10", { category: "Alimentação" }),
        card("expense", 800, "2026-11-11", { kind: "card_payment" }),
        card("expense", 300, "2026-11-12", { kind: "transfer" }),
        card("income", 300, "2026-11-12", { kind: "transfer" }),
        card("expense", 40, "2026-11-13", { kind: "refund", column: "income" }),
        card("expense", 200, "2026-10-30"),
      ],
      { hoje: "2026-11-15" }
    );
    expect(p.mes).toEqual({ entrou: 5000, saiu: 60, saldo: 4940 });
  });

  it("compara os últimos 7 dias com os 7 anteriores", () => {
    const p = calcularPulso(
      [
        card("expense", 70, "2026-11-15", { category: "Lazer" }),
        card("expense", 30, "2026-11-09", { category: "Alimentação" }),
        card("expense", 50, "2026-11-08"),
        card("expense", 25, "2026-11-02"),
      ],
      { hoje: "2026-11-15" }
    );
    expect(p.semana.saiu).toBe(100);
    expect(p.semana.semanaAnterior).toBe(75);
    expect(p.semana.variacao).toBe(33.33);
    expect(p.hoje.saiu).toBe(70);
    expect(p.topSemana[0]).toEqual({ categoria: "Lazer", valor: 70 });
  });

  it("guardado vem dos investimentos e reduz o que falta da meta", () => {
    const p = calcularPulso(
      [
        card("income", 3000, "2026-11-01"),
        card("expense", 500, "2026-11-03", { kind: "investment" }),
        card("income", 100, "2026-11-04", { kind: "investment" }),
        card("expense", 1000, "2026-11-10"),
      ],
      { hoje: "2026-11-21", meta: 1000 }
    );
    expect(p.guardado).toEqual({ aplicado: 500, resgatado: 100, liquido: 400, meta: 1000 });
    // folga = 3000 - 1000 - (1000 - 400) = 1400, por 10 dias (21 a 30)
    expect(p.ritmo.diasRestantes).toBe(10);
    expect(p.ritmo.folga).toBe(1400);
    expect(p.ritmo.podeGastarDia).toBe(140);
  });

  it("projeção soma o ritmo atual e o que já está agendado", () => {
    const p = calcularPulso(
      [card("income", 4000, "2026-11-30"), card("expense", 300, "2026-11-10"), card("expense", 200, "2026-11-25")],
      { hoje: "2026-11-10" }
    );
    // média 30/dia, 20 dias depois de hoje, mais 200 agendado
    expect(p.ritmo.mediaDia).toBe(30);
    expect(p.ritmo.projecaoMes).toBe(300 + 30 * 20 + 200);
    expect(p.mes.entrou).toBe(0);
    expect(p.ritmo.podeGastarDia).toBe(166.67);
  });

  it("sem renda no mês não inventa um limite por dia", () => {
    const p = calcularPulso([card("expense", 50, "2026-11-02")], { hoje: "2026-11-02" });
    expect(p.ritmo.podeGastarDia).toBeNull();
    expect(p.semana.variacao).toBeNull();
  });
});
