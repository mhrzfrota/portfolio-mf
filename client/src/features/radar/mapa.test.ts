import { describe, expect, it } from "vitest";
import { ALTURA, CENTRO, LARGURA, angulo, azulejos, brilho, naJanela, nichoDo } from "./mapa";

describe("radar no mapa", () => {
  it("põe o centro de Fortaleza dentro da janela e Goiânia fora", () => {
    expect(naJanela(-3.7319, -38.5267).dentro).toBe(true);
    expect(naJanela(-16.68, -49.25).dentro).toBe(false);
    const c = naJanela(CENTRO.lat, CENTRO.lng);
    expect(Math.round(c.x)).toBe(LARGURA / 2);
    expect(Math.round(c.y)).toBe(ALTURA / 2);
  });
  it("mede o ângulo no sentido do relógio a partir do norte", () => {
    expect(angulo(LARGURA / 2, 0)).toBeCloseTo(0);
    expect(angulo(LARGURA, ALTURA / 2)).toBeCloseTo(90);
    expect(angulo(LARGURA / 2, ALTURA)).toBeCloseTo(180);
    expect(angulo(0, ALTURA / 2)).toBeCloseTo(270);
  });
  it("acende quando o feixe passa e apaga até o mínimo", () => {
    expect(brilho(90, 90)).toBeCloseTo(1);
    expect(brilho(90, 80)).toBeGreaterThan(brilho(90, 10));
    expect(brilho(90, 100)).toBeCloseTo(0.3); // o feixe ainda não chegou
  });
  it("cobre a janela inteira com azulejos", () => {
    const t = azulejos();
    expect(Math.min(...t.map((a) => a.x))).toBeLessThanOrEqual(0);
    expect(Math.max(...t.map((a) => a.x + 256))).toBeGreaterThanOrEqual(LARGURA);
    expect(Math.max(...t.map((a) => a.y + 256))).toBeGreaterThanOrEqual(ALTURA);
  });
  it("separa os nichos pelo segmento e pelos serviços", () => {
    expect(nichoDo({ segmento: "Loja de seminovos", servicos: ["site"] })).toBe("veiculos");
    expect(nichoDo({ segmento: "Revenda de veículos", servicos: ["site"] })).toBe("veiculos");
    expect(nichoDo({ segmento: "Clínica Odontológica", servicos: ["site"] })).toBe("odonto");
    expect(nichoDo({ segmento: "Clínica", servicos: ["sistema-agendamento"] })).toBe("odonto");
    expect(nichoDo({ segmento: "Arquitetura", servicos: ["site"] })).toBe("outros");
  });
});
