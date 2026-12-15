import { describe, expect, it } from "vitest";
import { suggestCategory } from "./categorize.ts";
import { limparDescricaoBanco } from "./openfinance.ts";

// Formatos reais do extrato do Bradesco pelo Open Finance (2026-12-15), com loja e documento trocados.
describe("extrato cru do Bradesco", () => {
  it("tira o prefixo da compra no débito e o número do documento", () => {
    expect(limparDescricaoBanco("COMPRA CARTAO VISA - EASY PARK - DOCTO: 500113")).toBe("Easy Park");
    expect(limparDescricaoBanco("COMPRA CARTAO VISA - OrganizacaoHelio - DOCTO: 462793")).toBe("OrganizacaoHelio");
    expect(limparDescricaoBanco("COMPRA CARTAO VISA - SUPER CUMBUCO ATA - DOCTO: 1")).toBe("Super Cumbuco Ata");
  });

  it("PIX ganha o nome da outra ponta, sem a data", () => {
    expect(limparDescricaoBanco("PIX RECEBIDO - REM: FULANO DE TAL 01/11 - DOCTO: 1852570")).toBe("Pix · Fulano de Tal");
    expect(limparDescricaoBanco("PIX RECEBIDO - REM FULANO DE TAL F")).toBe("Pix · Fulano de Tal F");
  });

  it("cobranças do limite ganham nome legível", () => {
    expect(limparDescricaoBanco("ENCARGOS LIMITE DE CRED - ENCARGO - 07,73% - DOCTO: 9193717")).toBe("Juros do limite da conta");
    expect(limparDescricaoBanco("IOF S/ UTILIZACAO LIMITE")).toBe("IOF do limite da conta");
  });

  it("descrição de outro banco volta igual", () => {
    expect(limparDescricaoBanco("Pix enviado")).toBe("Pix enviado");
    expect(limparDescricaoBanco("iFood *Restaurante")).toBe("iFood *Restaurante");
  });

  it("categoriza as lojas que caíam em Outros", () => {
    const cat = (t: string) => suggestCategory(t, []);
    expect(cat("Super Cumbuco COMPRA CARTAO VISA - SUPER CUMBUCO - DOCTO: 1")).toBe("Alimentação");
    expect(cat("Super Frangolandia")).toBe("Alimentação");
    expect(cat("Orange Coffe")).toBe("Alimentação");
    expect(cat("ChurrascariaMdc")).toBe("Alimentação");
    expect(cat("Espetim da Lou II")).toBe("Alimentação");
    expect(cat("Easy Park")).toBe("Transporte");
    expect(cat("Grand Parking")).toBe("Transporte");
    expect(cat("Centro Fashion Estac COMPRA CARTAO VISA - CENTRO FASHION ESTAC - DOCTO: 1")).toBe("Transporte");
    expect(cat("Auto Pecas Padre Cic")).toBe("Transporte");
    expect(cat("Mormaco Bar Ltda")).toBe("Lazer");
    expect(cat("Zig*outro Beach")).toBe("Lazer");
    expect(cat("Marpharma")).toBe("Saúde");
    expect(cat("Juros do limite da conta ENCARGOS LIMITE DE CRED")).toBe("Tarifas e juros");
    expect(cat("IOF do limite da conta")).toBe("Tarifas e juros");
  });

  it("não confunde com o que já tinha regra", () => {
    const cat = (t: string) => suggestCategory(t, []);
    expect(cat("Supergasbras")).toBe("Gás");
    expect(cat("Mercado Pago")).toBe("Outros");
    expect(cat("Posto Via Sul")).toBe("Gasolina");
    expect(cat("Parque Aquático")).not.toBe("Transporte");
  });
});
