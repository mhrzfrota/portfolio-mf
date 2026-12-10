import type { Lead } from "@shared/radar/tipos";

/**
 * Radar no mapa (2026-12-09, pedido do Matheus): um mapa fixo de Fortaleza em
 * azulejos, com a varredura girando a partir do centro. Desde 2026-12-10 o mapa é
 * claro: o cinza-claro da Esri (base e, por cima, os nomes de bairros e ruas), que
 * abre sem chave. A CARTO passou a exigir chave. Antes de vender o Radar como
 * produto, trocar por um provedor com licença comercial e chave própria (MapTiler,
 * Stadia ou uma conta da Esri). Tudo é
 * desenhado numa janela de 1200 x 720 pixels de mundo no zoom 12 (cerca de 46 x 27 km,
 * de Caucaia a Aquiraz; era 960 x 720 até 2026-12-10),
 * que escala com a tela: o SVG usa a mesma janela como viewBox.
 */
export const ZOOM = 12;
export const LARGURA = 1200;
export const ALTURA = 720;
export const TILE = 256;
/** Centro da varredura: pega de Caucaia a Eusébio. */
export const CENTRO = { lat: -3.768, lng: -38.522 };

/** Pixel de mundo (Web Mercator) no zoom dado. */
export function paraMundo(lat: number, lng: number, zoom = ZOOM) {
  const escala = TILE * 2 ** zoom;
  const s = Math.sin((lat * Math.PI) / 180);
  return {
    x: ((lng + 180) / 360) * escala,
    y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * escala,
  };
}

const origem = (() => {
  const c = paraMundo(CENTRO.lat, CENTRO.lng);
  return { x: c.x - LARGURA / 2, y: c.y - ALTURA / 2 };
})();

/** Posição na janela (0..LARGURA, 0..ALTURA); fora dela, `dentro` é falso. */
export function naJanela(lat: number, lng: number) {
  const p = paraMundo(lat, lng);
  const x = p.x - origem.x;
  const y = p.y - origem.y;
  const margem = 6;
  return { x, y, dentro: x >= margem && x <= LARGURA - margem && y >= margem && y <= ALTURA - margem };
}

/** Os azulejos que cobrem a janela, com a posição de cada um em pixels da janela. */
const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services/Canvas";

export function azulejos() {
  const lista: { url: string; rotulos: string; x: number; y: number }[] = [];
  const x0 = Math.floor(origem.x / TILE);
  const y0 = Math.floor(origem.y / TILE);
  const x1 = Math.floor((origem.x + LARGURA) / TILE);
  const y1 = Math.floor((origem.y + ALTURA) / TILE);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      lista.push({
        url: `${ESRI}/World_Light_Gray_Base/MapServer/tile/${ZOOM}/${ty}/${tx}`,
        rotulos: `${ESRI}/World_Light_Gray_Reference/MapServer/tile/${ZOOM}/${ty}/${tx}`,
        x: tx * TILE - origem.x, y: ty * TILE - origem.y,
      });
    }
  }
  return lista;
}

/** Ângulo do ponto visto do centro da janela, em graus no sentido do relógio a partir do norte. */
export function angulo(x: number, y: number) {
  const graus = (Math.atan2(x - LARGURA / 2, -(y - ALTURA / 2)) * 180) / Math.PI;
  return (graus + 360) % 360;
}

/**
 * Brilho do ponto conforme a varredura: 1 quando o feixe acabou de passar e
 * apaga até `minimo` antes da próxima volta.
 */
export function brilho(anguloFeixe: number, anguloPonto: number, minimo = 0.3) {
  const atras = (anguloFeixe - anguloPonto + 360) % 360;
  const resto = Math.max(0, 1 - atras / 300);
  return minimo + (1 - minimo) * resto ** 1.6;
}

/** Metros por pixel no zoom do mapa, na latitude do centro (para os anéis de distância). */
export function metrosPorPixel(lat = CENTRO.lat, zoom = ZOOM) {
  return (156543.03392 * Math.cos((lat * Math.PI) / 180)) / 2 ** zoom;
}

export type Nicho = "veiculos" | "odonto" | "outros";
/** Cores pensadas para o mapa claro: o azul da MF, um verde-água fechado e um grafite. */
export const NICHOS: Record<Nicho, { nome: string; cor: string }> = {
  veiculos: { nome: "Veículos", cor: "#0C2AFE" },
  odonto: { nome: "Odontologia", cor: "#0E9A78" },
  outros: { nome: "Outros nichos", cor: "#5B6475" },
};

const semAcento = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** O nicho pelo segmento (texto livre) e pelos serviços do lead. */
export function nichoDo(lead: Pick<Lead, "segmento" | "servicos">): Nicho {
  const s = semAcento(lead.segmento ?? "");
  if (/odonto|dentist|dental|sorriso|ortodon|implante/.test(s) || lead.servicos?.includes("sistema-agendamento")) return "odonto";
  if (/veicul|seminov|carro|automov|autos?\b|motor|moto\b|concession|revenda/.test(s) || lead.servicos?.includes("trafego-pago")) return "veiculos";
  return "outros";
}

/** Raio do ponto pela nota: de 5 a 9 pixels de janela. */
export const raioDoPonto = (pontuacao: number) => 5 + Math.round((Math.min(100, Math.max(0, pontuacao)) / 100) * 4);
