import { afterEach, expect, test, vi } from "vitest";
import type { Lead } from "../../shared/radar/tipos.ts";
import { distanciaKm, executarGeo, localizarNoMaps, localizarNoMunicipio, mesmoNegocio, RAIO_CIDADE_KM } from "./geo.ts";
import * as maps from "./maps.ts";
import * as armazem from "./armazem.ts";

const lead = { id: "teste", nome: "Clínica São Luís", cidade: "Fortaleza", uf: "CE",
  contato: { whatsapp: "+55 85 98765-4321", telefone: "3234-9876" } } as Lead;
const itemOSM = { lat: "-3.73", lon: "-38.52", display_name: "Rua do Sol", address: { city: "Fortaleza" } };
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

test("compara os oito últimos dígitos ou pelo menos 60% das palavras significativas", () => {
  expect(mesmoNegocio("Loja Azul", "Loja Verde", "+55 85 98765-4321", "8765-4321")).toBe(true);
  expect(mesmoNegocio("Clínica de São Luís Ltda.", "Clinica Sao Luis")).toBe(true);
  expect(mesmoNegocio("Alfa Beta Gama X Y", "Alfa Beta Gama")).toBe(true);
  expect(mesmoNegocio("Oficina Norte", "Oficina Sul", "9876", "9876")).toBe(false);
  expect(mesmoNegocio("Ltda", "de")).toBe(false);
});

test("usa a primeira ficha compatível com coordenadas brasileiras e distingue nome de telefone", () => {
  const candidato = maps.paraCandidato({ title: "Clinica Sao Luis", latitude: "-3.73", longitude: "-38.52" });
  const porZap = { ...candidato, nome: "Outro título", telefone: "8765-4321" };
  expect(localizarNoMaps(lead, [porZap])?.confianca).toBe("alta");
  expect(localizarNoMaps(lead, [{ ...porZap, lng: 0 }, candidato, porZap])?.confianca).toBe("media");
});

test("Nominatim exige município exato e coordenadas válidas", () => {
  expect(localizarNoMunicipio(lead, itemOSM)).toMatchObject({ confianca: "baixa", local: { fonte: "nominatim" } });
  expect(localizarNoMunicipio(lead, { ...itemOSM, address: { town: "Fortaleza dos Nogueiras" } })).toBeUndefined();
  expect(localizarNoMunicipio(lead, { ...itemOSM, address: { suburb: "Fortaleza" } })).toBeUndefined();
  expect(localizarNoMunicipio(lead, { ...itemOSM, address: { city: "Fortaleza", "ISO3166-2-lvl4": "BR-SP" } })).toBeUndefined();
  expect(localizarNoMunicipio(lead, { ...itemOSM, lat: "" })).toBeUndefined();
});

test("prévia filtra os leads e usa Nominatim quando a ficha do Maps não corresponde", async () => {
  vi.spyOn(armazem, "lerLeads").mockResolvedValue([
    { ...lead, id: "geocodificado", local: { lat: -3, lng: -38, fonte: "manual" } },
    { ...lead, id: "outro" }, lead,
  ]);
  const gravacao = vi.spyOn(armazem, "salvarLocalLead").mockRejectedValue(new Error("Gravação inesperada"));
  const busca = vi.spyOn(maps, "buscarCsvMaps").mockResolvedValue("arquivo");
  vi.spyOn(maps, "lerCandidatos").mockResolvedValue([]);
  const consultar = vi.fn().mockResolvedValue(Response.json([itemOSM]));
  vi.stubGlobal("fetch", consultar);
  const tabela = vi.spyOn(console, "table").mockImplementation(() => {});
  await executarGeo(["--limite", "1", "--so", "teste"]);
  expect(busca).toHaveBeenCalledTimes(1);
  expect(busca).toHaveBeenCalledWith(maps.KIT_PADRAO, "Clínica São Luís Fortaleza CE", "Fortaleza, CE", "1");
  const [url, opcoes] = consultar.mock.calls[0];
  expect(url.searchParams.get("countrycodes")).toBe("br");
  expect(opcoes.headers["User-Agent"]).toBe("mf-radar/1.0");
  expect(tabela).toHaveBeenCalledWith([expect.objectContaining({ id: "teste", confiança: "baixa", "lat,lng": "-3.73,-38.52" })]);
  expect(gravacao).not.toHaveBeenCalled();
});

test("distanciaKm mede a distância e põe o centro do Brasil fora do raio de Fortaleza", () => {
    const fortaleza = { lat: -3.7319, lng: -38.5267 };
    expect(distanciaKm(fortaleza, { lat: -3.7623, lng: -38.5467 })).toBeLessThan(5);
    expect(distanciaKm(fortaleza, { lat: -14.4095, lng: -51.3168 })).toBeGreaterThan(RAIO_CIDADE_KM);
});
