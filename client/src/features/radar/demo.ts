import { CRITERIOS, type CriterioId } from "@shared/radar/criterios";
import type { EstadoEnvio } from "@shared/radar/envio";
import type { Etapa, Registro } from "@shared/radar/funil";
import type { Avaliacao, Envio, Lead, Servico } from "@shared/radar/tipos";

/**
 * Radar de demonstração (2026-12-10): leads fictícios espalhados por Fortaleza para
 * abrir o Radar sem login (/dev/radar), gravar conteúdo e mostrar a interessados sem
 * expor negócios reais. Nada aqui é de um negócio de verdade: nomes, contatos e
 * evidências são inventados, e os links apontam para example.com.
 */

type Semente = { nome: string; bairro: string; lat: number; lng: number; nicho: "veiculos" | "odonto" | "outros"; cidade?: string; uf?: string };

const SEMENTES: Semente[] = [
  { nome: "Odonto Aldeota", bairro: "Aldeota", lat: -3.7365, lng: -38.509, nicho: "odonto" },
  { nome: "Sorriso Meireles", bairro: "Meireles", lat: -3.7262, lng: -38.4985, nicho: "odonto" },
  { nome: "Clínica Dental Varjota", bairro: "Varjota", lat: -3.7331, lng: -38.4893, nicho: "odonto" },
  { nome: "Orto Papicu", bairro: "Papicu", lat: -3.7378, lng: -38.4797, nicho: "odonto" },
  { nome: "Odonto Cocó", bairro: "Cocó", lat: -3.7486, lng: -38.4876, nicho: "odonto" },
  { nome: "Implantes Dionísio", bairro: "Dionísio Torres", lat: -3.7449, lng: -38.5093, nicho: "odonto" },
  { nome: "Dental Fátima", bairro: "Fátima", lat: -3.7503, lng: -38.5282, nicho: "odonto" },
  { nome: "Sorriso Messejana", bairro: "Messejana", lat: -3.8317, lng: -38.4918, nicho: "odonto" },
  { nome: "Odonto Parangaba", bairro: "Parangaba", lat: -3.7764, lng: -38.5598, nicho: "odonto" },
  { nome: "Clínica Oral Montese", bairro: "Montese", lat: -3.7618, lng: -38.5417, nicho: "odonto" },
  { nome: "Odonto Cambeba", bairro: "Cambeba", lat: -3.8004, lng: -38.4838, nicho: "odonto" },
  { nome: "Dental Benfica", bairro: "Benfica", lat: -3.7419, lng: -38.5381, nicho: "odonto" },
  { nome: "Seminovos Washington Soares", bairro: "Edson Queiroz", lat: -3.7722, lng: -38.4781, nicho: "veiculos" },
  { nome: "Auto Center Messejana", bairro: "Messejana", lat: -3.8279, lng: -38.4961, nicho: "veiculos" },
  { nome: "Veículos Parangaba", bairro: "Parangaba", lat: -3.7795, lng: -38.5652, nicho: "veiculos" },
  { nome: "Multimarcas Água Fria", bairro: "Água Fria", lat: -3.7718, lng: -38.4929, nicho: "veiculos" },
  { nome: "Carros Maraponga", bairro: "Maraponga", lat: -3.7899, lng: -38.5651, nicho: "veiculos" },
  { nome: "Motors Bezerra de Menezes", bairro: "São Gerardo", lat: -3.7352, lng: -38.5536, nicho: "veiculos" },
  { nome: "Seminovos Aguanambi", bairro: "José Bonifácio", lat: -3.7472, lng: -38.5188, nicho: "veiculos" },
  { nome: "Auto Mondubim", bairro: "Mondubim", lat: -3.8128, lng: -38.5823, nicho: "veiculos" },
  { nome: "Revenda Passaré", bairro: "Passaré", lat: -3.8001, lng: -38.5351, nicho: "veiculos" },
  { nome: "Veículos Antônio Bezerra", bairro: "Antônio Bezerra", lat: -3.7402, lng: -38.5902, nicho: "veiculos" },
  { nome: "Seminovos Eusébio", bairro: "Centro", lat: -3.8897, lng: -38.4503, nicho: "veiculos", cidade: "Eusébio" },
  { nome: "Pilates Meireles", bairro: "Meireles", lat: -3.7243, lng: -38.5054, nicho: "outros" },
  { nome: "Estética Aldeota", bairro: "Aldeota", lat: -3.7398, lng: -38.5012, nicho: "outros" },
  { nome: "Academia Benfica", bairro: "Benfica", lat: -3.7446, lng: -38.5343, nicho: "outros" },
  { nome: "Buffet Cidade dos Funcionários", bairro: "Cidade dos Funcionários", lat: -3.7921, lng: -38.5009, nicho: "outros" },
  { nome: "Pet Shop Sapiranga", bairro: "Sapiranga", lat: -3.7929, lng: -38.4652, nicho: "outros" },
  { nome: "Imobiliária Praia de Iracema", bairro: "Praia de Iracema", lat: -3.7203, lng: -38.5148, nicho: "outros" },
  { nome: "Studio de Beleza Jacarecanga", bairro: "Jacarecanga", lat: -3.7238, lng: -38.5479, nicho: "outros" },
  { nome: "Escola de Inglês Barra", bairro: "Barra do Ceará", lat: -3.7031, lng: -38.5879, nicho: "outros" },
  { nome: "Ótica Caucaia", bairro: "Centro", lat: -3.7368, lng: -38.6531, nicho: "outros", cidade: "Caucaia" },
  { nome: "Móveis Maracanaú", bairro: "Centro", lat: -3.8769, lng: -38.6258, nicho: "outros", cidade: "Maracanaú" },
  // Fora do mapa: sem endereço ou longe de Fortaleza.
  { nome: "Odonto Sobral", bairro: "", lat: NaN, lng: NaN, nicho: "odonto", cidade: "Sobral" },
  { nome: "Seminovos Juazeiro", bairro: "", lat: NaN, lng: NaN, nicho: "veiculos", cidade: "Juazeiro do Norte" },
  { nome: "Clínica Sorrir Teresina", bairro: "", lat: NaN, lng: NaN, nicho: "odonto", cidade: "Teresina", uf: "PI" },
  { nome: "Auto Peças Crato", bairro: "", lat: NaN, lng: NaN, nicho: "outros", cidade: "Crato" },
];

/** Gerador com semente: a demonstração sai igual em toda abertura. */
function sorteador(semente: number) {
  let s = semente >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SEGMENTO = { odonto: "Clínica odontológica", veiculos: "Loja de veículos seminovos", outros: "" } as const;
const OUTROS: Record<string, string> = {
  Pilates: "Estúdio de pilates", Estética: "Clínica de estética", Academia: "Academia", Buffet: "Buffet de festas",
  Pet: "Pet shop", Imobiliária: "Imobiliária", Studio: "Salão de beleza", Escola: "Escola de idiomas", Ótica: "Ótica",
  Móveis: "Loja de móveis", Auto: "Autopeças",
};
const OPORTUNIDADE = {
  odonto: "Marca avaliação só pelo WhatsApp: uma agenda online ligada aos anúncios tira o vai e volta de mensagens.",
  veiculos: "Estoque bom e nenhum anúncio ativo: campanha por carro, com o WhatsApp do vendedor, traz o comprador certo.",
  outros: "Perfil ativo e sem site: uma página simples com o WhatsApp e as avaliações vira vitrine no Google.",
} as const;
const SERVICOS: Record<Semente["nicho"], Servico[]> = {
  odonto: ["sistema-agendamento", "landing-page"],
  veiculos: ["trafego-pago", "catalogo"],
  outros: ["site", "landing-page"],
};

const slug = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, ".").replace(/^\.|\.$/g, "");

function demoLead(s: Semente, i: number): Lead {
  const r = sorteador(i * 7919 + 17);
  const usuario = `${slug(s.nome)}.demo`;
  const criterios = {} as Record<CriterioId, Avaliacao>;
  // Uns quentes, a maioria morna, alguns frios: o mapa precisa mostrar a diferença.
  const chance = i % 5 === 0 ? 0.85 : i % 3 === 0 ? 0.35 : 0.6;
  let pontuacao = 0;
  for (const c of CRITERIOS) {
    // Decisor nunca identificado na demonstração: ninguém chega a 100, como na vida real.
    const ok = c.id !== "decisor_identificado" && r() < chance;
    if (ok) pontuacao += c.pontos;
    criterios[c.id] = { ok, evidencia: ok ? "Sinal conferido na demonstração (dado fictício)." : "Sem sinal na demonstração.", fonte: "https://example.com" };
  }
  const segmento = s.nicho === "outros" ? OUTROS[s.nome.split(" ")[0]] ?? "Comércio local" : SEGMENTO[s.nicho];
  const local = Number.isFinite(s.lat) ? { lat: s.lat, lng: s.lng, bairro: s.bairro, fonte: "manual" as const } : undefined;
  const dia = String(1 + (i % 9)).padStart(2, "0");
  return {
    origem: "agente",
    id: usuario,
    nome: s.nome,
    segmento,
    cidade: s.cidade ?? "Fortaleza",
    uf: s.uf ?? "CE",
    instagram: { usuario, seguidores: 800 + Math.round(r() * 9000), ultimoPost: `2026-12-${dia}`, postsUltimos30Dias: 3 + Math.round(r() * 14) },
    site: {},
    ...(local ? { local } : {}),
    contato: { whatsapp: "+55 85 90000-0000" },
    problemas: ["Dado fictício da demonstração."],
    oportunidade: OPORTUNIDADE[s.nicho],
    servicos: SERVICOS[s.nicho],
    criterios,
    abordagem: {
      canal: "instagram",
      mensagem: `Oi, pessoal da ${s.nome}! Sou o Matheus, da MF Services. Vi o perfil de vocês e tive uma ideia rápida para trazer mais clientes. Posso mandar?`,
    },
    pontuacao,
    analisadoEm: `2026-12-${dia}`,
    fontes: ["https://example.com"],
  };
}

export function estadoDemo(): EstadoEnvio {
  const leads = SEMENTES.map(demoLead);
  const agora = "2026-12-10T09:00:00.000Z";
  const envios: Envio[] = leads.filter((l) => l.pontuacao >= 60).slice(0, 8).map((l, i) => ({
    id: `${l.id}:primeira`, leadId: l.id, canal: "instagram", destino: l.instagram!.usuario, tipo: "primeira",
    mensagem: l.abordagem.mensagem, status: i < 5 ? "rascunho" : i < 7 ? "enviado" : "aprovado", criadoEm: agora,
  }));
  const etapas: Etapa[] = ["abordado", "respondeu", "reuniao", "proposta"];
  const registros: Record<string, Registro> = Object.fromEntries(leads.slice(0, 8).map((l, i) => [l.id, { etapa: etapas[i % etapas.length], anotacao: "", atualizadoEm: agora }]));
  return {
    leads,
    envios,
    registros,
    bloqueados: [],
    config: {
      clienteIdeal: {
        descricao: "Negócio local de Fortaleza que já vende pelo Instagram e perde cliente por não ter site, agenda online ou anúncio.",
        nichos: ["Clínicas odontológicas", "Lojas de veículos", "Comércio local"],
        regioes: ["Fortaleza", "Região metropolitana"],
        sinais: ["Posta toda semana", "Marca tudo pelo WhatsApp", "Boas avaliações no Google"],
        fora: ["Franquias grandes", "Perfis parados há mais de 30 dias"],
      },
      oferta: { primeira: "Uma ideia rápida, sem vender.", followupDias: 3 },
      envio: { canal: "instagram", conta: "", limiteDiario: 20, intervaloMinSeg: 90, intervaloMaxSeg: 240, janela: { inicio: "09:00", fim: "18:00" }, soDiasUteis: true, pausado: false, notaMinima: 60 },
    },
  };
}
