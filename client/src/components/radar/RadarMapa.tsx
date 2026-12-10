import { useEffect, useMemo, useRef, useState } from "react";
import { ExternalLink, MapPinOff, Radar as IconeRadar, X } from "lucide-react";
import { faixaDa, FAIXAS } from "@shared/radar/criterios";
import { linkInstagram } from "@shared/radar/formato";
import type { Lead } from "@shared/radar/tipos";
import {
  ALTURA, LARGURA, NICHOS, TILE, angulo, azulejos, brilho, metrosPorPixel, naJanela, nichoDo, raioDoPonto, type Nicho,
} from "@/features/radar/mapa";

/** Uma volta do feixe, em milissegundos. */
const VOLTA = 6000;
const ANEIS_KM = [3, 6, 10, 15];

type Ponto = { lead: Lead; nicho: Nicho; x: number; y: number; angulo: number };

/**
 * Radar visual (2026-12-09, pedido do Matheus): o feixe varre o mapa de Fortaleza
 * e acende os leads quando passa. Quem não tem coordenada (ou fica fora da janela)
 * aparece no canto, em "Fora do mapa".
 */
export default function RadarMapa({ leads, aoAbrirLead }: { leads: Lead[]; aoAbrirLead: (id: string) => void }) {
  const [filtro, setFiltro] = useState<Nicho | "todos">("todos");
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const [mapaFalhou, setMapaFalhou] = useState(false);
  const feixe = useRef<HTMLDivElement>(null);
  const pontosRef = useRef(new Map<string, SVGGElement>());
  const tiles = useMemo(azulejos, []);
  const pxPorKm = 1000 / metrosPorPixel();

  const { noMapa, foraDoMapa, contagem } = useMemo(() => {
    const noMapa: Ponto[] = [];
    const foraDoMapa: { lead: Lead; nicho: Nicho }[] = [];
    const contagem: Record<Nicho | "todos", number> = { todos: 0, veiculos: 0, odonto: 0, outros: 0 };
    for (const lead of leads) {
      const nicho = nichoDo(lead);
      contagem.todos++;
      contagem[nicho]++;
      if (filtro !== "todos" && filtro !== nicho) continue;
      const pos = lead.local ? naJanela(lead.local.lat, lead.local.lng) : null;
      if (pos?.dentro) noMapa.push({ lead, nicho, x: pos.x, y: pos.y, angulo: angulo(pos.x, pos.y) });
      else foraDoMapa.push({ lead, nicho });
    }
    noMapa.sort((a, b) => a.lead.pontuacao - b.lead.pontuacao); // os melhores por cima
    foraDoMapa.sort((a, b) => b.lead.pontuacao - a.lead.pontuacao);
    return { noMapa, foraDoMapa, contagem };
  }, [leads, filtro]);

  // A varredura: um quadro por vez, mexendo direto no DOM (sem renderizar o React a cada quadro).
  useEffect(() => {
    const parado = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const pintar = (graus: number) => {
      if (feixe.current) feixe.current.style.transform = `translate(-50%, -50%) rotate(${graus}deg)`;
      for (const p of noMapa) {
        const g = pontosRef.current.get(p.lead.id);
        if (!g) continue;
        const b = parado ? 1 : brilho(graus, p.angulo);
        g.style.opacity = String(b);
        const halo = g.firstElementChild as SVGCircleElement | null;
        if (halo) halo.setAttribute("r", String(raioDoPonto(p.lead.pontuacao) * (1.4 + b * 1.6)));
      }
    };
    if (parado) { pintar(0); return; }
    let quadro = 0;
    const inicio = performance.now();
    const loop = (agora: number) => { pintar((((agora - inicio) % VOLTA) / VOLTA) * 360); quadro = requestAnimationFrame(loop); };
    quadro = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(quadro);
  }, [noMapa]);

  const atual = leads.find((l) => l.id === selecionado) ?? null;
  const pct = (v: number, total: number) => `${(v / total) * 100}%`;

  return <section className="min-w-0 rounded-xl border border-white/[0.08] bg-[var(--i-s1)] p-3 sm:p-4">
    <div className="mb-3 flex flex-wrap items-center gap-2">
      <p className="mr-auto flex items-center gap-2 text-sm font-medium text-white"><IconeRadar size={16} className="text-[#6F85FF]" />
        {noMapa.length} no mapa <span className="text-white/35">·</span> <span className="text-white/55">{foraDoMapa.length} fora do mapa</span></p>
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Nicho">
        {(["todos", "veiculos", "odonto", "outros"] as const).map((n) => {
          const ativo = filtro === n;
          return <button key={n} type="button" role="radio" aria-checked={ativo} onClick={() => setFiltro(n)}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-[12px] font-medium transition-colors ${ativo ? "border-white/30 bg-white/[0.12] text-white" : "border-white/10 text-white/60 hover:text-white"}`}>
            {n !== "todos" && <span className="h-2 w-2 rounded-full" style={{ background: NICHOS[n].cor }} aria-hidden="true" />}
            {n === "todos" ? "Todos" : NICHOS[n].nome}<span className="text-white/40">{contagem[n]}</span>
          </button>;
        })}
      </div>
    </div>

    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_260px]">
      {/* A tela do radar */}
      <div className="relative w-full overflow-hidden rounded-lg border border-[#6F85FF]/20 bg-[#05070d]" style={{ aspectRatio: `${LARGURA} / ${ALTURA}` }}>
        {!mapaFalhou && tiles.map((t) => <img key={t.url} src={t.url} alt="" draggable={false} loading="lazy" onError={() => setMapaFalhou(true)}
          className="pointer-events-none absolute max-w-none select-none"
          style={{ left: pct(t.x, LARGURA), top: pct(t.y, ALTURA), width: pct(TILE, LARGURA), height: pct(TILE, ALTURA),
            filter: "grayscale(1) invert(1) brightness(0.62) contrast(1.25) sepia(0.5) hue-rotate(185deg) saturate(2.4)", opacity: 0.55 }} />)}
        {/* Vinheta: escurece as bordas e puxa o olho para o centro */}
        <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(ellipse at center, transparent 35%, rgba(5,7,13,.78) 100%)" }} />
        {/* Feixe */}
        <div ref={feixe} aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 aspect-square rounded-full motion-reduce:hidden"
          style={{ width: "135%", background: "conic-gradient(from 0deg, transparent 0deg, transparent 290deg, rgba(76,104,255,0.05) 315deg, rgba(76,104,255,0.32) 358deg, rgba(160,178,255,0.75) 360deg)", transform: "translate(-50%, -50%)" }} />
        <svg viewBox={`0 0 ${LARGURA} ${ALTURA}`} className="absolute inset-0 h-full w-full" role="img" aria-label={`Mapa de Fortaleza com ${noMapa.length} leads`}>
          {/* Anéis de distância e cruz */}
          <g fill="none" stroke="#6F85FF" strokeOpacity="0.22">
            {ANEIS_KM.map((km) => <circle key={km} cx={LARGURA / 2} cy={ALTURA / 2} r={km * pxPorKm} strokeDasharray={km === 15 ? "0" : "3 6"} />)}
            <line x1={LARGURA / 2} y1={0} x2={LARGURA / 2} y2={ALTURA} strokeOpacity="0.12" />
            <line x1={0} y1={ALTURA / 2} x2={LARGURA} y2={ALTURA / 2} strokeOpacity="0.12" />
          </g>
          {ANEIS_KM.map((km) => <text key={km} x={LARGURA / 2 + 4} y={ALTURA / 2 - km * pxPorKm + 13} fontSize="11" fill="#8FA0FF" fillOpacity="0.55">{km} km</text>)}
          <circle cx={LARGURA / 2} cy={ALTURA / 2} r="3.5" fill="#A9B6FF" />
          {/* Leads */}
          {noMapa.map((p) => {
            const r = raioDoPonto(p.lead.pontuacao);
            const cor = NICHOS[p.nicho].cor;
            const quente = faixaDa(p.lead.pontuacao) === "quente";
            const ativo = selecionado === p.lead.id;
            return <g key={p.lead.id} ref={(el) => { if (el) pontosRef.current.set(p.lead.id, el); else pontosRef.current.delete(p.lead.id); }}
              role="button" tabIndex={0} aria-label={`${p.lead.nome}, nota ${p.lead.pontuacao}`} className="cursor-pointer outline-none"
              onClick={() => setSelecionado(p.lead.id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSelecionado(p.lead.id); } }}>
              <circle cx={p.x} cy={p.y} r={r * 2} fill={cor} fillOpacity={quente ? 0.28 : 0.16} />
              <circle cx={p.x} cy={p.y} r={r} fill={cor} stroke={ativo ? "#fff" : "#05070d"} strokeWidth={ativo ? 2.5 : 1.5} />
              <title>{`${p.lead.nome} · ${p.lead.pontuacao}`}</title>
            </g>;
          })}
          {atual?.local && (() => { const p = naJanela(atual.local.lat, atual.local.lng); return p.dentro ? <g pointerEvents="none">
            <circle cx={p.x} cy={p.y} r="18" fill="none" stroke="#fff" strokeOpacity="0.7" />
            <text x={p.x + 14} y={p.y - 14} fontSize="14" fontWeight="600" fill="#fff" paintOrder="stroke" stroke="#05070d" strokeWidth="4">{atual.nome}</text>
          </g> : null; })()}
        </svg>
        {mapaFalhou && <p className="absolute left-3 top-3 rounded-md bg-black/60 px-2 py-1 text-[11px] text-white/60">Mapa sem conexão: os pontos continuam na posição certa.</p>}
        {atual && <div className="absolute bottom-3 left-3 z-10 hidden w-[300px] sm:block"><CartaoLead lead={atual} aoFechar={() => setSelecionado(null)} aoAbrir={() => aoAbrirLead(atual.id)} /></div>}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="absolute bottom-1 right-2 text-[10px] text-white/40 hover:text-white/70">© OpenStreetMap</a>
      </div>

      {/* No celular o cartão vem embaixo do mapa, para não cobrir os pontos. */}
      {atual && <div className="sm:hidden"><CartaoLead lead={atual} aoFechar={() => setSelecionado(null)} aoAbrir={() => aoAbrirLead(atual.id)} /></div>}

      {/* Fora do mapa */}
      <aside className="min-w-0 rounded-lg border border-white/[0.07] bg-white/[0.02] p-3">
        <h3 className="mb-2 flex items-center gap-2 text-[12px] font-semibold uppercase tracking-wide text-white/50"><MapPinOff size={13} /> Fora do mapa <span className="font-normal text-white/35">{foraDoMapa.length}</span></h3>
        <p className="mb-2 text-[11px] leading-snug text-white/40">Sem endereço ainda ou longe de Fortaleza.</p>
        <ul className="max-h-[52dvh] space-y-1 overflow-y-auto lg:max-h-[440px]" style={{ scrollbarWidth: "thin", scrollbarColor: "rgba(255,255,255,0.14) transparent" }}>
          {foraDoMapa.map(({ lead, nicho }) => <li key={lead.id}>
            <button type="button" onClick={() => setSelecionado(lead.id)} aria-pressed={selecionado === lead.id}
              className={`flex min-h-10 w-full items-center gap-2 rounded-md px-2 text-left text-[12.5px] ${selecionado === lead.id ? "bg-white/[0.1]" : "hover:bg-white/[0.05]"}`}>
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: NICHOS[nicho].cor }} aria-hidden="true" />
              <span className="mr-auto min-w-0 truncate text-white/85">{lead.nome}<span className="block truncate text-[10.5px] text-white/40">{lead.cidade}/{lead.uf}</span></span>
              <span className="text-[12px] font-semibold tabular-nums text-white/70">{lead.pontuacao}</span>
            </button>
          </li>)}
          {!foraDoMapa.length && <li className="px-2 py-3 text-[12px] text-white/40">Todos estão no mapa.</li>}
        </ul>
      </aside>
    </div>
  </section>;
}

function CartaoLead({ lead, aoFechar, aoAbrir }: { lead: Lead; aoFechar: () => void; aoAbrir: () => void }) {
  const faixa = faixaDa(lead.pontuacao);
  const nicho = nichoDo(lead);
  return <div className="rounded-lg border border-white/15 bg-[#0b0e17]/92 p-3 shadow-2xl backdrop-blur">
    <div className="flex items-start gap-2">
      <div className="mr-auto min-w-0">
        <p className="flex items-center gap-1.5 text-[10.5px] uppercase tracking-wide text-white/45"><span className="h-1.5 w-1.5 rounded-full" style={{ background: NICHOS[nicho].cor }} />{lead.segmento}</p>
        <p className="truncate text-[15px] font-semibold text-white">{lead.nome}</p>
        <p className="truncate text-[11.5px] text-white/50">{lead.local?.bairro ? `${lead.local.bairro} · ` : ""}{lead.cidade}/{lead.uf}</p>
      </div>
      <div className="text-right"><p className="text-[22px] font-semibold leading-none tabular-nums text-white">{lead.pontuacao}</p><p className="text-[10.5px] text-white/45">{FAIXAS[faixa].nome}</p></div>
      <button type="button" onClick={aoFechar} aria-label="Fechar" className="-mr-1 -mt-1 grid h-8 w-8 place-items-center rounded-md text-white/50 hover:bg-white/10 hover:text-white"><X size={15} /></button>
    </div>
    {lead.oportunidade && <p className="mt-2 line-clamp-2 text-[12px] leading-snug text-white/70">{lead.oportunidade}</p>}
    <div className="mt-2.5 flex gap-2">
      <button type="button" onClick={aoAbrir} className="inline-flex min-h-9 flex-1 items-center justify-center rounded-md bg-[#0C2AFE] px-3 text-[12px] font-medium text-white hover:bg-[#2440ff]">Ver o lead</button>
      {lead.instagram && <a href={linkInstagram(lead.instagram.usuario)} target="_blank" rel="noreferrer" className="inline-flex min-h-9 items-center gap-1 rounded-md border border-white/15 px-3 text-[12px] text-white/80 hover:bg-white/10">@{lead.instagram.usuario.length > 14 ? `${lead.instagram.usuario.slice(0, 13)}…` : lead.instagram.usuario} <ExternalLink size={12} /></a>}
    </div>
  </div>;
}
