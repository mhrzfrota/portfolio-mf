import { describe, expect, it } from "vitest";
import { distribuicao, marcaDoBanco, resumirBancos, totaisDaCarteira } from "./carteira";

const vinculos = [
  { id: "nu", bank_name: "Nubank" },
  { id: "pp", bank_name: "PicPay" },
  { id: "c6", bank_name: "C6 Bank" },
];
const contas = [
  { link_id: "nu", type: "BANK", balance: 5000, bill_due_date: null },
  { link_id: "nu", type: "CREDIT", balance: 1240.9, bill_due_date: "2026-12-20" },
  { link_id: "nu", type: "CREDIT", balance: 0, bill_due_date: "2026-12-15" },
  { link_id: "pp", type: "BANK", balance: 1200.1, bill_due_date: null },
  { link_id: "c6", type: "BANK", balance: 0.2, bill_due_date: null },
];
const investimentos = [
  { link_id: "pp", balance: 800 },
  { link_id: "nu", balance: 100 },
];

describe("carteira", () => {
  it("põe o PicPay como principal mesmo com menos dinheiro e ordena o resto pelo total", () => {
    const bancos = resumirBancos(vinculos, contas, investimentos);
    expect(bancos.map((b) => b.nome)).toEqual(["PicPay", "Nubank", "C6 Bank"]);
    expect(bancos[0].principal).toBe(true);
    expect(bancos.filter((b) => b.principal)).toHaveLength(1);
  });

  it("soma conta, guardado e só as faturas abertas, com o vencimento mais próximo delas", () => {
    const nu = resumirBancos(vinculos, contas, investimentos).find((b) => b.id === "nu")!;
    expect(nu).toMatchObject({ emConta: 5000, guardado: 100, fatura: 1240.9, vencimento: "2026-12-20" });
  });

  it("sem PicPay, o principal é o que tem mais dinheiro", () => {
    const bancos = resumirBancos(vinculos.filter((v) => v.id !== "pp"), contas, investimentos);
    expect(bancos[0]).toMatchObject({ nome: "Nubank", principal: true });
  });

  it("totais sem erro de centavo", () => {
    const bancos = resumirBancos(vinculos, contas, investimentos);
    const t = totaisDaCarteira(bancos, [
      { id: "f", nome: "Fatura", data: "2026-12-20", valor: 1240.9 },
      { id: "a", nome: "Aluguel", data: "2026-12-10", valor: 0.1 },
    ]);
    expect(t).toEqual({ tenho: 7100.3, emConta: 6200.3, guardado: 900, devo: 1241, sobra: 5859.3 });
  });

  it("distribuição ignora saldo negativo e não divide por zero", () => {
    const bancos = resumirBancos(
      [{ id: "a", bank_name: "PicPay" }, { id: "b", bank_name: "Nubank" }],
      [{ link_id: "a", type: "BANK", balance: 300, bill_due_date: null }, { link_id: "b", type: "BANK", balance: -50, bill_due_date: null }],
      []
    );
    expect(distribuicao(bancos)).toEqual([{ id: "a", fatia: 1 }, { id: "b", fatia: 0 }]);
    expect(distribuicao([])).toEqual([]);
  });

  it("reconhece a marca pelo nome e cai no padrão quando não conhece", () => {
    expect(marcaDoBanco("PicPay").cor).toBe("#11A65A");
    expect(marcaDoBanco("Banco Desconhecido").cor).toBe("#1C2A6B");
  });
});
