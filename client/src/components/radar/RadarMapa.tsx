import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ArrowUpRight, Check, MapPinOff, Radar as IconeRadar, X } from "lucide-react";
import { CRITERIOS, faixaDa, FAIXAS } from "@shared/radar/criterios";
import { linkInstagram } from "@shared/radar/formato";
import type { Lead } from "@shared/radar/tipos";
import {
  ALTURA, LARGURA, NICHOS, TILE, angulo, azulejos, brilho, metrosPorPixel, naJanela, nichoDo, raioDoPonto, type Nicho,
} from "@/features/radar/mapa";

/** Uma volta do feixe, em milissegundos. */
const VOLTA = 6000;
const ANEIS_KM = [3, 6, 10, 15];
const TINTA = "#14161b";

type Ponto = { lead: Lead; nicho: Nicho; x: number; y: number; angulo: number };
type Lista = "mapa" | "fora";

/**
 * Radar visual (2026-12-09; redesenhado em 2026-12-10 para virar produto): o feixe
 * varre o mapa claro de Fortaleza e acende os negócios quando passa. Cor é o nicho,
 * tamanho é a nota, anel em volta é lead quente. O mapa cabe na altura da tela; ao
 * lado (embaixo no celular) fica o lead escolhido, ou o "como usar", e a lista.
 */
export default function RadarMapa({ leads, aoAbrirLead }: { leads: Lead[]; aoAbrirLead: (id: string) => void }) {
  const [filtro, setFiltro] = useState<Nicho | "todos">("todos");
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const [realce, setRealce] = useState<string | null>(null);
  const [lista, setLista] = useState<Lista>("mapa");
  const [mapaFalhou, setMapaFalhou] = useState(false);
  const [largura, setLargura] = useState(LARGURA);
  const mundo = useRef<HTMLDivElement>(null);
  const feixe = useRef<HTMLDivElement>(null);
  const pontosRef = useRef(new Map<string, SVGGElement>());
  const tiles = useMemo(azulejos, []);
  const pxPorKm = 1000 / metrosPorPixel();

  // No celular o mapa encolhe: pontos e textos crescem na mesma proporção para continuarem legíveis.
  useEffect(() => {
    const el = mundo.current;
    if (!el) return;
    const obs = new ResizeObserver(([e]) => setLargura(e.contentRect.width || LARGURA));
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  const f = Math.min(2.4, Math.max(1, (0.62 * LARGURA) / largura));

  const { noMapa, foraDoMapa, contagem, quentes } = useMemo(() => {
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
    const quentes = noMapa.filter((p) => faixaDa(p.lead.pontuacao) === "quente").length;
    return { noMapa, foraDoMapa, contagem, quentes };
  }, [leads, filtro]);

  // A varredura: um quadro por vez, mexendo direto no DOM (sem renderizar o React a cada quadro).
  useEffect(() => {
    const parado = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const pintar = (graus: number) => {
      if (feixe.current) feixe.current.style.transform = `translate(-50%, -50%) rotate(${graus}deg)`;
      for (const p of noMapa) {
        const g = pontosRef.current.get(p.lead.id);
        if (!g) continue;
        const b = parado ? 1 : brilho(graus, p.angulo, 0.42);
        g.style.opacity = String(b);
        const halo = g.firstElementChild as SVGCircleElement | null;
        if (halo) {
          halo.setAttribute("r", String(raioDoPonto(p.lead.pontuacao) * f * (1.3 + b * 1.9)));
          halo.setAttribute("fill-opacity", String(0.06 + b * 0.16));
        }
      }
    };
    if (parado) { pintar(0); return; }
    let quadro = 0;
    const inicio = performance.now();
    const loop = (agora: number) => { pintar((((agora - inicio) % VOLTA) / VOLTA) * 360); quadro = requestAnimationFrame(loop); };
    quadro = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(quadro);
  }, [noMapa, f]);

  const atual = leads.find((l) => l.id === selecionado) ?? null;
  const pct = (v: number, total: number) => `${(v / total) * 100}%`;
  const escolher = (id: string) => setSelecionado((s) => (s === id ? null : id));
  const itens = lista === "mapa" ? [...noMapa].reverse() : foraDoMapa;

  // Nome em cima do ponto escolhido e do que está sob o mouse na lista.
  const marcados = [selecionado, realce].filter((id, i, a): id is string => !!id && a.indexOf(id) === i)
    .map((id) => noMapa.find((p) => p.lead.id === id)).filter((p): p is Ponto => !!p);

  return <section className="min-w-0">
    {/* Filtro por nicho e o resumo da varredura */}
    <div className="mb-3 flex flex-wrap items-center gap-2">
      <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Nicho">
        {(["todos", "veiculos", "odonto", "outros"] as const).map((n) => {
          const ativo = filtro === n;
          return <button key={n} type="button" role="radio" aria-checked={ativo} onClick={() => setFiltro(n)}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-medium transition-colors ${ativo ? "border-transparent bg-[#14161b] text-[#ffffff]" : "border-[var(--i-linha)] bg-[var(--i-s1)] text-white/65 hover:text-white"}`}>
            {n !== "todos" && <span className="h-2 w-2 rounded-full" style={{ background: NICHOS[n].cor }} aria-hidden="true" />}
            {n === "todos" ? "Todos" : NICHOS[n].nome}<span className={ativo ? "text-[#ffffff]/60" : "text-white/35"}>{contagem[n]}</span>
          </button>;
        })}
      </div>
      <p className="ml-auto text-[12.5px] tabular-nums text-white/55">
        <strong className="font-semibold text-white">{noMapa.length}</strong> no mapa · <strong className="font-semibold text-[#0C2AFE]">{quentes}</strong> quentes · {foraDoMapa.length} fora
      </p>
    </div>

    <div className="flex flex-col gap-3 lg:flex-row lg:items-stretch">
      {/* A tela do radar: cabe na altura da janela e mantém a proporção do mapa */}
      <div
        className="relative mx-auto aspect-square w-[min(100%,max(480px,var(--palco)))] sm:aspect-[5/3] shrink-0 overflow-hidden rounded-2xl border border-[var(--i-linha)] bg-[#eceef1] lg:mx-0 lg:w-[min(calc(100%_-_352px),max(640px,var(--palco)))]"
        style={{ "--palco": "calc((100dvh - 340px) * 5 / 3)" } as CSSProperties}>
        {/* O mundo tem a proporção do mapa (5:3); no celular a tela é quadrada e corta as laterais, mantendo o centro. */}
        <div ref={mundo} className="absolute left-1/2 top-0 h-full -translate-x-1/2" style={{ aspectRatio: `${LARGURA} / ${ALTURA}` }}>
        {!mapaFalhou && tiles.flatMap((t) => [t.url, t.rotulos].map((url) => <img key={url} src={url} alt="" draggable={false} loading="lazy" onError={() => setMapaFalhou(true)}
          className="pointer-events-none absolute max-w-none select-none"
          style={{ left: pct(t.x, LARGURA), top: pct(t.y, ALTURA), width: pct(TILE, LARGURA), height: pct(TILE, ALTURA) }} />))}
        {/* Bordas esmaecidas: o olho vai para o centro da varredura */}
        <div className="pointer-events-none absolute inset-0" style={{ background: "radial-gradient(ellipse at center, transparent 48%, rgba(236,238,241,0.72) 100%)" }} />
        {/* Feixe */}
        <div ref={feixe} aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 aspect-square rounded-full mix-blend-multiply motion-reduce:hidden"
          style={{ width: "135%", transform: "translate(-50%, -50%)",
            background: "conic-gradient(from 0deg, transparent 0deg, transparent 292deg, rgba(12,42,254,0.035) 318deg, rgba(12,42,254,0.16) 356deg, rgba(12,42,254,0.5) 359.4deg, transparent 360deg)" }} />
        <svg viewBox={`0 0 ${LARGURA} ${ALTURA}`} className="absolute inset-0 h-full w-full" role="img" aria-label={`Mapa de Fortaleza com ${noMapa.length} negócios`}>
          {/* Anéis de distância e cruz */}
          <g fill="none" stroke="#0C2AFE" strokeOpacity="0.2" strokeWidth={f}>
            {ANEIS_KM.map((km) => <circle key={km} cx={LARGURA / 2} cy={ALTURA / 2} r={km * pxPorKm} strokeDasharray={km === 15 ? undefined : `${3 * f} ${6 * f}`} />)}
            <line x1={LARGURA / 2} y1={0} x2={LARGURA / 2} y2={ALTURA} strokeOpacity="0.1" />
            <line x1={0} y1={ALTURA / 2} x2={LARGURA} y2={ALTURA / 2} strokeOpacity="0.1" />
          </g>
          {ANEIS_KM.map((km) => <text key={km} x={LARGURA / 2 + 5 * f} y={ALTURA / 2 - km * pxPorKm + 13 * f} fontSize={10.5 * f} fontWeight="600" fill="#0C2AFE" fillOpacity="0.55" paintOrder="stroke" stroke="#ffffff" strokeWidth={3 * f} strokeOpacity="0.8">{km} km</text>)}
          <circle cx={LARGURA / 2} cy={ALTURA / 2} r={9 * f} fill="#0C2AFE" fillOpacity="0.12" className="motion-safe:animate-pulse" />
          <circle cx={LARGURA / 2} cy={ALTURA / 2} r={3.5 * f} fill="#0C2AFE" stroke="#ffffff" strokeWidth={1.5 * f} />
          {/* Negócios */}
          {noMapa.map((p) => {
            const r = raioDoPonto(p.lead.pontuacao) * f;
            const cor = NICHOS[p.nicho].cor;
            const quente = faixaDa(p.lead.pontuacao) === "quente";
            const ativo = selecionado === p.lead.id || realce === p.lead.id;
            return <g key={p.lead.id} ref={(el) => { if (el) pontosRef.current.set(p.lead.id, el); else pontosRef.current.delete(p.lead.id); }}
              role="button" tabIndex={0} aria-label={`${p.lead.nome}, nota ${p.lead.pontuacao}`} aria-pressed={selecionado === p.lead.id}
              className="cursor-pointer outline-none [&:focus-visible>circle:last-of-type]:stroke-[#14161b]"
              onClick={() => escolher(p.lead.id)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); escolher(p.lead.id); } }}>
              <circle cx={p.x} cy={p.y} r={r * 2} fill={cor} fillOpacity={0.12} />
              {quente && <circle cx={p.x} cy={p.y} r={r + 3.5 * f} fill="none" stroke={cor} strokeOpacity="0.5" strokeWidth={1.25 * f} />}
              <circle cx={p.x} cy={p.y} r={ativo ? r * 1.25 : r} fill={cor} stroke="#ffffff" strokeWidth={(ativo ? 2.5 : 1.75) * f} />
              <title>{`${p.lead.nome} · ${p.lead.pontuacao}`}</title>
            </g>;
          })}
          {marcados.map((p) => {
            const esquerda = p.x > LARGURA - 260;
            return <g key={`rotulo-${p.lead.id}`} pointerEvents="none">
              <circle cx={p.x} cy={p.y} r={16 * f} fill="none" stroke={TINTA} strokeOpacity="0.55" strokeWidth={1.25 * f} />
              <text x={p.x + (esquerda ? -20 : 20) * f} y={p.y + 4.5 * f} textAnchor={esquerda ? "end" : "start"} fontSize={13 * f} fontWeight="650"
                fill={TINTA} paintOrder="stroke" stroke="#ffffff" strokeWidth={4.5 * f} strokeLinejoin="round">{p.lead.nome}</text>
            </g>;
          })}
        </svg>
        </div>

        {/* Selo de varredura e legenda */}
        <p className="pointer-events-none absolute left-3 top-3 flex items-center gap-2 rounded-full bg-[#ffffff]/90 px-2.5 py-1 text-[11.5px] font-medium text-[#14161b] shadow-[0_1px_3px_rgba(20,22,27,0.12)] backdrop-blur">
          <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full rounded-full bg-[#0C2AFE] opacity-60 motion-safe:animate-ping" /><span className="relative inline-flex h-2 w-2 rounded-full bg-[#0C2AFE]" /></span>
          Varrendo Fortaleza
        </p>
        <div className="pointer-events-none absolute bottom-3 left-3 hidden items-center gap-3 rounded-lg bg-[#ffffff]/90 px-2.5 py-1.5 text-[11px] text-[#4a505c] shadow-[0_1px_3px_rgba(20,22,27,0.12)] backdrop-blur sm:flex">
          {(Object.keys(NICHOS) as Nicho[]).map((n) => <span key={n} className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: NICHOS[n].cor }} />{NICHOS[n].nome}</span>)}
          <span className="h-3 w-px bg-[#14161b]/15" />
          <span>Tamanho = nota · anel = quente</span>
        </div>
        {mapaFalhou && <p className="absolute right-3 top-3 rounded-md bg-[#ffffff]/90 px-2 py-1 text-[11px] text-[#4a505c]">Mapa sem conexão: os pontos seguem na posição certa.</p>}
        <p className="absolute bottom-1 right-2 text-[9.5px] text-[#4a505c]/70">© <a href="https://www.esri.com" target="_blank" rel="noreferrer" className="hover:underline">Esri</a> · © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="hover:underline">OpenStreetMap</a></p>
      </div>

      {/* Painel: o lead escolhido (ou como usar) e a lista */}
      <aside className="relative min-w-0 lg:min-w-[340px] lg:flex-1">
        <div className="flex flex-col gap-3 lg:absolute lg:inset-0">
          {atual ? <CartaoLead lead={atual} aoFechar={() => setSelecionado(null)} aoAbrir={() => aoAbrirLead(atual.id)} />
            : <ComoUsar quentes={quentes} />}

          <div className="flex min-h-0 flex-1 flex-col rounded-2xl border border-[var(--i-linha)] bg-[var(--i-s1)]">
            <div className="flex gap-1 border-b border-[var(--i-linha)] p-1.5" role="tablist" aria-label="Lista de negócios">
              {([["mapa", "No mapa", noMapa.length], ["fora", "Fora do mapa", foraDoMapa.length]] as const).map(([id, nome, n]) =>
                <button key={id} type="button" role="tab" aria-selected={lista === id} onClick={() => setLista(id)}
                  className={`inline-flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-lg text-[12.5px] font-medium transition-colors ${lista === id ? "bg-[var(--i-s3)] text-white" : "text-white/50 hover:text-white"}`}>
                  {id === "fora" && <MapPinOff size={13} />}{nome}<span className="tabular-nums text-white/40">{n}</span>
                </button>)}
            </div>
            {lista === "fora" && <p className="px-3 pt-2 text-[11.5px] leading-snug text-white/45">Sem endereço ainda ou longe de Fortaleza.</p>}
            <ul className="max-h-[46dvh] min-h-0 flex-1 overflow-y-auto p-1.5 lg:max-h-none" style={{ scrollbarWidth: "thin" }}>
              {itens.map(({ lead, nicho }) => {
                const ativo = selecionado === lead.id;
                return <li key={lead.id}>
                  <button type="button" onClick={() => escolher(lead.id)} aria-pressed={ativo}
                    onMouseEnter={() => setRealce(lead.id)} onMouseLeave={() => setRealce(null)} onFocus={() => setRealce(lead.id)} onBlur={() => setRealce(null)}
                    className={`flex min-h-11 w-full items-center gap-2.5 rounded-lg px-2.5 text-left transition-colors ${ativo ? "bg-[#0C2AFE]/[0.07]" : "hover:bg-[var(--i-s2)]"}`}>
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: NICHOS[nicho].cor }} aria-hidden="true" />
                    <span className="mr-auto min-w-0">
                      <span className="block truncate text-[13px] font-medium text-white">{lead.nome}</span>
                      <span className="block truncate text-[11.5px] text-white/45">{lead.local?.bairro ? `${lead.local.bairro} · ` : ""}{lead.cidade}/{lead.uf}</span>
                    </span>
                    <Nota pontuacao={lead.pontuacao} />
                  </button>
                </li>;
              })}
              {!itens.length && <li className="px-3 py-6 text-center text-[12.5px] text-white/45">{lista === "fora" ? "Todos estão no mapa." : "Nenhum negócio deste nicho no mapa."}</li>}
            </ul>
          </div>
        </div>
      </aside>
    </div>
  </section>;
}

const ESTILO_FAIXA = {
  quente: "bg-[#0C2AFE] text-[#ffffff]",
  morno: "bg-amber-100 text-amber-900",
  frio: "bg-[var(--i-s3)] text-white/60",
} as const;

function Nota({ pontuacao }: { pontuacao: number }) {
  return <span className={`inline-flex min-w-9 justify-center rounded-md px-1.5 py-0.5 text-[12px] font-semibold tabular-nums ${ESTILO_FAIXA[faixaDa(pontuacao)]}`}>{pontuacao}</span>;
}

function ComoUsar({ quentes }: { quentes: number }) {
  const passos = [
    "O feixe gira a partir do centro de Fortaleza e acende cada negócio quando passa.",
    "Cor é o nicho, tamanho é a nota. Anel em volta é lead quente.",
    "Toque num ponto (ou na lista) para ver por que ele é um bom cliente e abrir a mensagem pronta.",
  ];
  return <div className="rounded-2xl border border-[var(--i-linha)] bg-[var(--i-s1)] p-4">
    <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#0C2AFE]"><IconeRadar size={14} /> Como usar</p>
    <ol className="mt-3 space-y-2.5">
      {passos.map((p, i) => <li key={p} className="flex gap-3 text-[13px] leading-snug text-white/75">
        <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-[var(--i-s3)] text-[11px] font-semibold tabular-nums text-white/70">{i + 1}</span>{p}
      </li>)}
    </ol>
    {quentes > 0 && <p className="mt-3 rounded-lg bg-[#0C2AFE]/[0.06] px-3 py-2 text-[12.5px] text-[#0C2AFE]">{quentes === 1 ? "1 lead quente" : `${quentes} leads quentes`} no mapa agora. Comece por eles.</p>}
  </div>;
}

function CartaoLead({ lead, aoFechar, aoAbrir }: { lead: Lead; aoFechar: () => void; aoAbrir: () => void }) {
  const faixa = faixaDa(lead.pontuacao);
  const nicho = nichoDo(lead);
  const sinais = CRITERIOS.filter((c) => lead.criterios[c.id]?.ok);
  return <div className="rounded-2xl border border-[var(--i-linha)] bg-[var(--i-s1)] p-4 shadow-[0_1px_2px_rgba(20,22,27,0.05)]">
    <div className="flex items-start gap-3">
      <div className="mr-auto min-w-0">
        <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.06em] text-white/45"><span className="h-1.5 w-1.5 rounded-full" style={{ background: NICHOS[nicho].cor }} />{lead.segmento}</p>
        <h3 className="mt-1 text-[17px] font-semibold leading-tight tracking-tight text-white">{lead.nome}</h3>
        <p className="mt-0.5 truncate text-[12.5px] text-white/50">{lead.local?.bairro ? `${lead.local.bairro} · ` : ""}{lead.cidade}/{lead.uf}</p>
      </div>
      <div className="text-right">
        <p className="text-[28px] font-semibold leading-none tracking-tight tabular-nums text-white">{lead.pontuacao}</p>
        <span className={`mt-1 inline-block rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold ${ESTILO_FAIXA[faixa]}`}>{FAIXAS[faixa].nome}</span>
      </div>
      <button type="button" onClick={aoFechar} aria-label="Fechar" className="-mr-1.5 -mt-1.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg text-white/45 hover:bg-[var(--i-s3)] hover:text-white"><X size={16} /></button>
    </div>
    {lead.oportunidade && <p className="mt-3 text-[13px] leading-relaxed text-white/75">{lead.oportunidade}</p>}
    {sinais.length > 0 && <div className="mt-3">
      <p className="text-[11px] font-medium text-white/45">{sinais.length} de {CRITERIOS.length} sinais de bom cliente</p>
      <ul className="mt-1.5 flex flex-wrap gap-1.5">
        {sinais.slice(0, 4).map((c) => <li key={c.id} className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11.5px] text-emerald-800"><Check size={12} />{c.nome}</li>)}
        {sinais.length > 4 && <li className="rounded-full bg-[var(--i-s3)] px-2 py-0.5 text-[11.5px] text-white/55">+{sinais.length - 4}</li>}
      </ul>
    </div>}
    <div className="mt-4 flex gap-2">
      <button type="button" onClick={aoAbrir} className="inline-flex min-h-10 flex-1 items-center justify-center rounded-lg bg-[#0C2AFE] px-3 text-[13px] font-semibold text-white transition-colors hover:bg-[#0a22d4]">Ver o lead e a mensagem</button>
      {lead.instagram && <a href={linkInstagram(lead.instagram.usuario)} target="_blank" rel="noreferrer" title={`@${lead.instagram.usuario}`}
        className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-[var(--i-linha)] px-3 text-[13px] text-white/75 transition-colors hover:bg-[var(--i-s2)] hover:text-white">Instagram <ArrowUpRight size={14} /></a>}
    </div>
  </div>;
}
