import { setTimeout as esperar } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import type { Lead, LocalLead } from "../../shared/radar/tipos.ts";
import { validarLocal } from "../../shared/radar/validar.ts";
import { comTrava, lerLeads, salvarLocalLead, usarDono } from "./armazem.ts";
import { buscarCsvMaps, KIT_PADRAO, lerCandidatos } from "./maps.ts";
import type { Candidato } from "./maps.ts";

type Achado = { local: LocalLead; confianca: "alta" | "media" | "baixa" };
type Proposta = { lead: Lead; achado: Achado };
const vazias = new Set("a o as os de da do das dos e em para ltda me epp".split(" "));

function normalizar(s: string) {
  return s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}
function palavras(s: string) {
  return new Set(normalizar(s).split(" ").filter(p => p && !vazias.has(p)));
}
function telefoneIgual(a?: string, b?: string) {
  const fim = a?.replace(/\D/g, "").slice(-8);
  return fim?.length === 8 && fim === b?.replace(/\D/g, "").slice(-8);
}
export function mesmoNegocio(nomeLead: string, tituloMaps: string, telefoneLead?: string, telefoneMaps?: string) {
  if (telefoneIgual(telefoneLead, telefoneMaps)) return true;
  const a = palavras(nomeLead), b = palavras(tituloMaps);
  const comuns = [...a].filter(p => b.has(p)).length;
  return comuns > 0 && comuns >= 0.6 * Math.max(a.size, b.size);
}

function numero(s: unknown): number {
  return typeof s === "string" && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(s.trim()) ? Number(s) : NaN;
}
function textoCurto(s: unknown) {
  return typeof s === "string" ? s.trim().slice(0, 200) || undefined : undefined;
}

export function localizarNoMaps(lead: Lead, candidatos: Candidato[]): Achado | undefined {
  for (const c of candidatos) {
    if (c.lat === undefined || c.lng === undefined) continue;
    const local: LocalLead = { lat: c.lat, lng: c.lng, fonte: "maps", endereco: textoCurto(c.endereco), bairro: textoCurto(c.bairro) };
    if (validarLocal(local).length) continue;
    const telefone = [lead.contato.telefone, lead.contato.whatsapp].find(t => telefoneIgual(t, c.telefone));
    if (mesmoNegocio(lead.nome, c.nome, telefone, c.telefone))
      return { local, confianca: telefone ? "alta" : "media" };
  }
}

type ResultadoOSM = { lat?: string; lon?: string; display_name?: string; address?: Record<string, string> };
export function localizarNoMunicipio(lead: Lead, item?: ResultadoOSM): Achado | undefined {
  const a = item?.address;
  const cidade = a?.city || a?.municipality || a?.town || a?.village;
  if (!cidade || normalizar(cidade) !== normalizar(lead.cidade)) return;
  if (a?.["ISO3166-2-lvl4"] && a["ISO3166-2-lvl4"] !== `BR-${lead.uf}`) return;
  const local: LocalLead = {
    lat: numero(item?.lat), lng: numero(item?.lon), fonte: "nominatim",
    endereco: textoCurto(item?.display_name), bairro: textoCurto(a?.suburb || a?.neighbourhood),
  };
  if (!validarLocal(local).length) return { local, confianca: "baixa" };
}

// A rodada processa os leads em série, inclusive quando a consulta anterior falhou.
let proximoPedido = 0;
async function pedirNominatim(q: string): Promise<ResultadoOSM[]> {
  await esperar(Math.max(0, proximoPedido - Date.now()));
  proximoPedido = Date.now() + 1000;
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.search = new URLSearchParams({
    format: "jsonv2", limit: "1", countrycodes: "br", addressdetails: "1", q,
  }).toString();
  const resposta = await fetch(url, { headers: { "User-Agent": "mf-radar/1.0" }, signal: AbortSignal.timeout(15_000) });
  if (!resposta.ok) throw new Error(`Nominatim respondeu HTTP ${resposta.status}`);
  return resposta.json();
}
async function buscarNominatim(lead: Lead, busca: string) {
  return localizarNoMunicipio(lead, (await pedirNominatim(busca))[0]);
}

/** Distância em km entre dois pontos (haversine). */
export function distanciaKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = Math.PI / 180, dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}
// Ficha do Maps sem endereço às vezes vem com o centro do Brasil (-14.4, -51.3): o ponto tem que ficar perto da cidade do lead.
export const RAIO_CIDADE_KM = 60;
const centros = new Map<string, { lat: number; lng: number } | null>();
async function centroDaCidade(lead: Lead) {
  const chave = `${lead.cidade}/${lead.uf}`;
  if (!centros.has(chave)) {
    const item = (await pedirNominatim(`${lead.cidade}, ${lead.uf}, Brasil`).catch(() => []))[0];
    const lat = numero(item?.lat), lng = numero(item?.lon);
    centros.set(chave, Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : null);
  }
  return centros.get(chave) ?? null;
}

async function buscarLocal(lead: Lead, kit: string) {
  const busca = `${lead.nome} ${lead.cidade} ${lead.uf}`;
  try {
    const csv = await buscarCsvMaps(kit, busca, `${lead.cidade}, ${lead.uf}`, "1");
    const achado = localizarNoMaps(lead, await lerCandidatos(csv));
    const centro = achado && await centroDaCidade(lead);
    if (achado && centro && distanciaKm(achado.local, centro) > RAIO_CIDADE_KM)
      console.error(`${lead.id}: ponto do Maps a ${Math.round(distanciaKm(achado.local, centro))} km de ${lead.cidade}, descartado.`);
    else if (achado) return achado;
  } catch {
    console.error(`${lead.id}: falha no kit do Maps, tentando Nominatim.`);
  }
  return buscarNominatim(lead, busca);
}

function ajuda() {
  console.log(`Uso: pnpm radar:geo -- [opções]
  Sem opções          procura até 30 leads sem local e mostra a prévia
  --so <id>           consulta apenas o lead indicado
  --limite <n>        máximo de leads consultados na rodada
  --gravar            salva as coordenadas de confiança alta ou média
  --aceitar-baixa     com --gravar, inclui resultados do Nominatim
  --manual <id> <lat> <lng> [--endereco "..."] [--bairro "..."]
                      define ou substitui o local do lead indicado
  --kit <pasta>       caminho do kit do Google Maps
  --dono <dono>       seleciona o Radar por e-mail ou UUID
  --ajuda             mostra esta ajuda`);
}

export async function executarGeo(args: string[]) {
  // Destaca o trio para que parseArgs não interprete coordenadas negativas como opções.
  const opcoes = [...args];
  const i = opcoes.indexOf("--manual");
  const manual = i < 0 ? undefined : opcoes.splice(i, 4).slice(1);
  const { values } = parseArgs({ args: opcoes, options: {
    so: { type: "string" }, limite: { type: "string", default: "30" },
    gravar: { type: "boolean" }, "aceitar-baixa": { type: "boolean" },
    endereco: { type: "string" }, bairro: { type: "string" },
    kit: { type: "string", default: KIT_PADRAO }, dono: { type: "string" },
    ajuda: { type: "boolean", short: "h" },
  } });
  if (values.ajuda) return ajuda();
  usarDono(values.dono);
  if (manual) {
    const [id, lat, lng] = manual;
    if (!id || manual.length !== 3) throw new Error("Use --manual <id> <lat> <lng>.");
    if (values.gravar || values["aceitar-baixa"] || values.so)
      throw new Error("Use --manual separadamente de --gravar, --aceitar-baixa e --so.");
    const local: LocalLead = { lat: numero(lat), lng: numero(lng), fonte: "manual", endereco: values.endereco, bairro: values.bairro };
    const erros = validarLocal(local);
    if (erros.length) throw new Error(erros.join("\n"));
    await comTrava(async () => {
      const lead = (await lerLeads()).find(l => l.id === id);
      if (!lead) throw new Error(`Lead ausente: ${id}`);
      if (!await salvarLocalLead(lead, local)) throw new Error("O lead mudou durante a edição. Tente novamente.");
    });
    console.log(`Local manual gravado em ${id}.`);
    return;
  }
  if (values.endereco !== undefined || values.bairro !== undefined)
    throw new Error("--endereco e --bairro exigem --manual.");
  const limite = Number(values.limite);
  if (!/^\d+$/.test(values.limite!) || !Number.isSafeInteger(limite)) throw new Error("--limite exige um inteiro não negativo.");
  const leads = (await lerLeads()).filter(l => !l.local && (values.so === undefined || l.id === values.so)).slice(0, limite);
  const linhas = [];
  const propostas: Proposta[] = [];
  for (const lead of leads) {
    let achado: Achado | undefined;
    try { achado = await buscarLocal(lead, values.kit!); }
    catch (e) { console.error(`${lead.id}: falha na consulta ao Nominatim (${e instanceof Error ? e.message : e}).`); }
    linhas.push({
      id: lead.id, nome: lead.nome, "lat,lng": achado ? `${achado.local.lat},${achado.local.lng}` : "",
      fonte: achado?.local.fonte ?? "", confiança: achado?.confianca ?? "", endereço: achado?.local.endereco ?? "",
    });
    if (achado && (achado.confianca !== "baixa" || values["aceitar-baixa"])) propostas.push({ lead, achado });
  }
  console.table(linhas);
  if (!values.gravar) return;
  let gravados = 0;
  await comTrava(async () => {
    for (const { lead, achado } of propostas) {
      if (await salvarLocalLead(lead, achado.local)) gravados++;
      else console.error(`${lead.id}: o lead mudou ou foi removido durante a busca. Ignorado.`);
    }
  });
  console.log(`Locais gravados: ${gravados}.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  executarGeo(args[0] === "--" ? args.slice(1) : args).catch(e => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  });
}
