import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type HTMLAttributes, type ReactNode } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { ArrowRight, ArrowLeft, ArrowUpRight, Check } from "lucide-react";

gsap.registerPlugin(ScrollTrigger);

/*
 * Página inicial da MF Services (versão 5, 2026-12-21).
 * Referência escolhida pelo Matheus: visionstds.com.br. Da referência vem o ritmo
 * (fundo escuro, título leve e grande, rótulo em mono, história que se revela na
 * rolagem, serviços num painel preso de três colunas, passos e chamada final).
 * Da MF vem o resto: azul royal no lugar do laranja, Plus Jakarta Sans, o texto
 * e os trabalhos reais. O portfólio antigo mora em /contato.
 */

const WHATSAPP = `https://wa.me/5585996370080?text=${encodeURIComponent("Olá, Matheus! Vim pelo site e quero conversar sobre a minha empresa.")}`;
const INSTAGRAM = "https://www.instagram.com/emefeservices/";
const PORTFOLIO = "/contato";

/** Logos dos clientes nas cores originais (tiradas dos projetos de cada um em 2026-12-21), com a altura ajustada ao formato de cada uma. */
const CLIENTES: { nome: string; arquivo: string; altura: string }[] = [
  { nome: "Lopes Veículos", arquivo: "lopes-veiculos", altura: "h-8" },
  { nome: "Villa's Comunicação Visual", arquivo: "villas", altura: "h-6" },
  { nome: "Lyre Store", arquivo: "lyre-store", altura: "h-8" },
  { nome: "TS Kite Center", arquivo: "ts-kite-center", altura: "h-9" },
  { nome: "Car Store", arquivo: "car-store", altura: "h-5" },
  { nome: "Amsterdam Advocacia", arquivo: "amsterdam", altura: "h-9" },
  { nome: "Via Shopping Car", arquivo: "via-shopping-car", altura: "h-6" },
  { nome: "Lopes Premium Car", arquivo: "lopes-premium-car", altura: "h-9" },
  { nome: "Barreto Fit", arquivo: "barreto-fit", altura: "h-7" },
  { nome: "TZ Produções", arquivo: "tz-producoes", altura: "h-9" },
  { nome: "Gigueto Academy", arquivo: "gigueto", altura: "h-9" },
  { nome: "AL Imports", arquivo: "al-imports", altura: "h-9" },
  { nome: "PH Motos", arquivo: "ph-motos", altura: "h-9" },
];

type Foto = { arquivo: string; w: number; h: number; alt: string };
const FOTOS = {
  lopes: { arquivo: "lopes-veiculos", w: 1600, h: 702, alt: "Site da Lopes Veículos com o estoque de carros" },
  villas: { arquivo: "villas-flow", w: 1600, h: 699, alt: "Sistema de demandas da Villa's Comunicação Visual" },
  lyre: { arquivo: "lyre-store", w: 1500, h: 655, alt: "Loja on-line da Lyre Store" },
  kite: { arquivo: "ts-kite-center", w: 1600, h: 699, alt: "Site da TS Kite Center, escola de kite no Cumbuco" },
  amsterdam: { arquivo: "amsterdam", w: 1600, h: 812, alt: "Landing page da Amsterdam Advocacia" },
  via: { arquivo: "via-shopping-car", w: 1600, h: 850, alt: "Site da Via Shopping Car com as ofertas e a busca de veículos" },
  carstore: { arquivo: "carstore", w: 1600, h: 700, alt: "Site da Car Store" },
  colegio: { arquivo: "colegio-lamarques", w: 1600, h: 700, alt: "Site do Colégio La' Marques" },
  tz: { arquivo: "tz-producoes", w: 1600, h: 700, alt: "Site da TZ Produções" },
  ramires: { arquivo: "ramires-personal", w: 1600, h: 700, alt: "Landing page do personal Ramires Barbosa" },
} satisfies Record<string, Foto>;

function Img({ foto, eager = false, className = "", sizes = "(min-width: 1024px) 33vw, 80vw" }: { foto: Foto; eager?: boolean; className?: string; sizes?: string }) {
  return (
    <img src={`/lp/projetos/${foto.arquivo}.webp`} srcSet={`/lp/projetos/${foto.arquivo}-800.webp 800w, /lp/projetos/${foto.arquivo}.webp ${foto.w}w`}
      sizes={sizes} alt={foto.alt} loading={eager ? "eager" : "lazy"} decoding="async"
      className={`block h-auto w-full ${className}`} />
  );
}

/** Botão em pílula com a seta num quadrado escuro à direita. */
function Botao({ href, children, estilo = "royal", externo = true, className = "" }: { href: string; children: ReactNode; estilo?: "royal" | "branco" | "fantasma"; externo?: boolean; className?: string }) {
  return (
    <a href={href} {...(externo ? { target: "_blank", rel: "noreferrer" } : {})} className={`lp-btn lp-btn-${estilo} ${className}`}>
      <span>{children}</span>
      <span className="lp-seta"><ArrowRight className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" /></span>
    </a>
  );
}

/** Rótulo em mono, com o ponto azul. */
function Rotulo({ children, className = "", ...resto }: HTMLAttributes<HTMLParagraphElement> & { "data-revelar"?: boolean }) {
  return (
    <p {...resto} className={`lp-rotulo ${className}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-anil shadow-[0_0_10px_2px_var(--color-anil)]" aria-hidden="true" />
      {children}
    </p>
  );
}

/** Bloco isométrico (cubo em três faces) na cor da MF. */
function Cubo({ tamanho = 56, tom = "azul", className = "", style }: { tamanho?: number; tom?: "azul" | "branco"; className?: string; style?: CSSProperties }) {
  const [topo, esq, dir] = tom === "azul" ? ["#6d86ff", "#2f4cff", "#0c2afe"] : ["#ffffff", "#d9dde8", "#aeb5c7"];
  return (
    <svg viewBox="0 0 60 64" width={tamanho} height={tamanho} className={className} style={style} aria-hidden="true">
      <path d="M30 2 58 17 30 32 2 17z" fill={topo} />
      <path d="M2 17 30 32v30L2 47z" fill={esq} />
      <path d="M58 17 30 32v30l28-15z" fill={dir} />
    </svg>
  );
}

/** Peça em L feita de três cubos, para o painel de serviços. */
function Peca({ forma }: { forma: number }) {
  const posicoes = [
    [[0, 0], [26, 14], [0, -30]],
    [[0, 0], [-26, 14], [26, 14]],
    [[0, 0], [0, -30], [26, -16]],
    [[0, 0], [26, 14], [52, 28]],
  ][forma % 4];
  return (
    <div className="relative hidden h-[96px] w-[120px] lg:block" aria-hidden="true">
      {posicoes.map(([x, y], i) => (
        <Cubo key={i} tamanho={52} tom="branco" className="absolute" style={{ left: 30 + x, top: 30 + y, zIndex: 100 + y }} />
      ))}
    </div>
  );
}

function Cabecalho() {
  return (
    <header className="fixed inset-x-0 top-0 z-40 px-3 pt-3 sm:px-6 sm:pt-4">
      <div className="mx-auto flex h-[60px] max-w-[1160px] items-center justify-between gap-3 rounded-[16px] border border-linha bg-breu/75 pl-5 pr-2 backdrop-blur-xl">
        <a href="#inicio" aria-label="MF Services, voltar ao início" className="flex min-h-[44px] items-center">
          <img src="/lp/logo-topbar.png" alt="MF Services" width={799} height={135} className="h-[19px] w-auto brightness-0 invert sm:h-[21px]" />
        </a>
        <nav aria-label="Seções" className="hidden items-center gap-7 text-[14px] text-nevoa lg:flex">
          <a href="#servicos" className="transition-colors hover:text-giz">Serviços</a>
          <a href="#trabalhos" className="transition-colors hover:text-giz">Trabalhos</a>
          <a href="#processo" className="transition-colors hover:text-giz">Como funciona</a>
          <a href={PORTFOLIO} className="transition-colors hover:text-giz">Portfólio</a>
        </nav>
        <Botao href={WHATSAPP} estilo="branco" className="!min-h-[44px] !text-[14px]">Fale comigo</Botao>
      </div>
    </header>
  );
}

/** Tela 1: parede inclinada com os trabalhos reais, título leve no meio e a faixa de clientes. */
function Inicio() {
  const parede = [FOTOS.lopes, FOTOS.villas, FOTOS.lyre, FOTOS.kite, FOTOS.amsterdam, FOTOS.carstore, FOTOS.colegio, FOTOS.tz, FOTOS.ramires];
  const colunas = [0, 1, 2, 3, 4].map((c) => [0, 1, 2, 3].map((l) => parede[(c * 2 + l) % parede.length]));
  return (
    <section id="inicio" className="relative isolate flex min-h-[100svh] flex-col overflow-hidden">
      <div className="pointer-events-none absolute inset-0 -z-10 [perspective:1400px]" aria-hidden="true">
        <div className="parede absolute left-1/2 top-1/2 grid w-[190vw] grid-cols-5 gap-5 sm:w-[150vw] lg:w-[125vw]"
          style={{ transform: "translate(-50%, -50%) rotateX(42deg) rotateZ(-14deg)" }}>
          {colunas.map((col, c) => (
            <div key={c} className="flex flex-col gap-5" style={{ animation: `lp-subir ${60 + c * 9}s linear infinite ${c % 2 ? "reverse" : ""}` }}>
              {[...col, ...col].map((f, i) => (
                <img key={i} src={`/lp/projetos/${f.arquivo}-800.webp`} alt="" width={800} loading={i < 4 ? "eager" : "lazy"} decoding="async"
                  className="block w-full rounded-[10px] border border-white/10 opacity-[0.62]" />
              ))}
            </div>
          ))}
        </div>
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgb(5_6_8/0.5)_0%,rgb(5_6_8/0.85)_55%,var(--color-breu)_80%)]" />
      </div>

      <div className="relative mx-auto flex w-full max-w-[1000px] flex-1 flex-col items-center justify-center px-5 pb-10 pt-[120px] text-center">
        <Rotulo className="entra justify-center max-[359px]:text-[10.5px] max-[359px]:tracking-[0.08em]"><span>Soluções digitais para sua empresa<span className="hidden sm:inline">&nbsp;· Fortaleza</span></span></Rotulo>
        <h1 className="entra mt-7 text-[clamp(2.6rem,7.2vw,5.4rem)] font-light leading-[1.02] tracking-[-0.045em] text-giz [overflow-wrap:anywhere]">
          Sua empresa no digital, <span className="text-anil">sob medida.</span>
        </h1>
        <div className="entra mt-10 flex w-full max-w-[340px] flex-col gap-3 sm:w-auto sm:max-w-none sm:flex-row sm:flex-wrap sm:justify-center">
          <Botao href={WHATSAPP} className="justify-between sm:justify-start">Conversar no WhatsApp</Botao>
          <Botao href="#trabalhos" estilo="fantasma" externo={false} className="justify-between sm:justify-start">Ver trabalhos</Botao>
        </div>
      </div>

      <div className="entra relative mx-auto mb-6 w-[calc(100%-24px)] max-w-[1160px] overflow-hidden rounded-[16px] border border-linha bg-breu-2/80 backdrop-blur-md sm:mb-8">
        <div className="flex items-center">
          <p className="hidden shrink-0 border-r border-linha px-5 py-5 font-mono text-[11px] uppercase tracking-[0.18em] text-nevoa md:block">Confiam na MF</p>
          <div className="relative min-w-0 flex-1 overflow-hidden py-4 [mask-image:linear-gradient(90deg,transparent,#000_8%,#000_92%,transparent)]">
            <ul className="flex w-max animate-[lp-esteira_50s_linear_infinite] items-center gap-14 pr-14 hover:[animation-play-state:paused]">
              {[...CLIENTES, ...CLIENTES].map((c, i) => (
                <li key={i} aria-hidden={i >= CLIENTES.length} className="flex h-10 shrink-0 items-center">
                  <img src={`/lp/clientes/${c.arquivo}.png`} alt={i < CLIENTES.length ? c.nome : ""} loading="lazy" decoding="async"
                    className={`${c.altura} w-auto`} />
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}

/** Linhas onduladas do fundo da história. */
function Ondas() {
  return (
    <svg className="ondas pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 1200 800" preserveAspectRatio="none" fill="none" aria-hidden="true">
      {Array.from({ length: 9 }, (_, i) => {
        const x = 60 + i * 135;
        const d = `M${x} -40 C ${x + 70} 80, ${x - 70} 200, ${x} 320 S ${x + 70} 560, ${x} 680 S ${x - 70} 800, ${x} 880`;
        return <path key={i} d={d} stroke="white" strokeOpacity="0.13" strokeWidth="1.2" vectorEffect="non-scaling-stroke" />;
      })}
    </svg>
  );
}

const HISTORIA: [string, string][] = [
  ["Seu cliente procura você", "no Instagram e no Google."],
  ["Mas a empresa ainda roda", "no caderno, na planilha e na memória."],
  ["Tenha um site que vende e um sistema que organiza,", "do jeito que a sua empresa trabalha."],
];

/** Tela 2: três frases que se acendem palavra por palavra com a rolagem, presas na tela. */
function Historia() {
  return (
    <section className="historia relative h-[100svh] overflow-hidden" aria-label="Por que um site e um sistema sob medida">
      <Ondas />
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-10 px-5">
        {HISTORIA.map(([cinza, branco], n) => (
          <p key={n} className={`frase absolute max-w-[980px] text-center text-[clamp(1.9rem,4.6vw,3.6rem)] font-light leading-[1.12] tracking-[-0.035em] ${n > 0 ? "opacity-0" : ""}`}>
            {`${cinza} ${branco}`.split(" ").map((p, i, todas) => (
              <span key={i} className={`palavra inline-block ${i < cinza.split(" ").length ? "text-nevoa" : "text-giz"} opacity-[0.18]`}>{p}{i < todas.length - 1 ? "\u00a0" : ""}</span>
            ))}
          </p>
        ))}
      </div>
      <p className="absolute inset-x-0 bottom-6 text-center font-mono text-[11px] uppercase tracking-[0.18em] text-nevoa/70">Role para continuar</p>
    </section>
  );
}

/** site: endereço no ar; sem site, o card diz que é sistema interno. */
const TRABALHOS: { foto: Foto; nome: string; cor: string; texto: string; site?: string }[] = [
  { foto: FOTOS.lopes, nome: "Lopes Veículos", cor: "#ffcc33", texto: "Site com o estoque de carros, painel da loja e anúncios no mesmo sistema.", site: "https://lopesveiculos.com" },
  { foto: FOTOS.via, nome: "Via Shopping Car", cor: "#ff5a5f", texto: "Site do shopping de veículos, com o estoque das lojas e contato pelo WhatsApp.", site: "https://viashoppingcar.com.br" },
  { foto: FOTOS.lyre, nome: "Lyre Store", cor: "#ff8fb1", texto: "Loja on-line com carrinho e pagamento por Pix e cartão.", site: "https://lyrestore.vercel.app" },
  { foto: FOTOS.kite, nome: "TS Kite Center", cor: "#5ee3c1", texto: "Site da escola de kite no Cumbuco, com aulas e contato.", site: "https://www.tskitecenter.com.br" },
  { foto: FOTOS.amsterdam, nome: "Amsterdam Advocacia", cor: "#c9b27c", texto: "Landing page do escritório, com atendimento pelo WhatsApp.", site: "https://amsterdan.vercel.app/" },
  { foto: FOTOS.carstore, nome: "Car Store", cor: "#ff7a5c", texto: "Site da loja de carros com o estoque atualizado.", site: "https://carstorepremium.com.br" },
  { foto: FOTOS.colegio, nome: "Colégio La' Marques", cor: "#9fa8ff", texto: "Site do colégio, com matrícula e contato.", site: "https://colegiolamarques.vercel.app/" },
];

/** Tela 3: trabalhos reais em fileira que desliza. */
function Trabalhos() {
  const trilho = useRef<HTMLDivElement>(null);
  const andar = (dir: number) => trilho.current?.scrollBy({ left: dir * Math.min(420, trilho.current.clientWidth * 0.85), behavior: "smooth" });
  return (
    <section id="trabalhos" className="py-20 sm:py-32">
      <div className="mx-auto flex max-w-[1160px] items-end justify-between gap-6 px-5 sm:px-8">
        <div>
          <Rotulo data-revelar>Trabalhos da MF</Rotulo>
          <h2 data-revelar className="lp-titulo mt-5">Feito para empresas <span className="text-nevoa">de Fortaleza e região</span></h2>
        </div>
        <div className="hidden shrink-0 gap-2 sm:flex">
          <button type="button" onClick={() => andar(-1)} aria-label="Trabalhos anteriores" className="lp-redondo"><ArrowLeft className="h-4 w-4" /></button>
          <button type="button" onClick={() => andar(1)} aria-label="Próximos trabalhos" className="lp-redondo"><ArrowRight className="h-4 w-4" /></button>
        </div>
      </div>
      <div ref={trilho} className="mt-12 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-4 [contain:paint] [scrollbar-width:none] sm:px-[max(2rem,calc((100vw_-_1160px)/2_+_2rem))] [&::-webkit-scrollbar]:hidden">
        {TRABALHOS.map((t) => (
          <article key={t.nome} className="w-[82vw] max-w-[340px] shrink-0 snap-start overflow-hidden rounded-[18px] border border-linha bg-breu-2 sm:w-[340px]">
            <div className="overflow-hidden border-b border-linha"><Img foto={t.foto} sizes="340px" className="transition-transform duration-700 ease-[var(--ease-expo)] hover:scale-[1.04]" /></div>
            <div className="p-5">
              <h3 className="text-[18px] font-medium tracking-[-0.02em]" style={{ color: t.cor }}>{t.nome}</h3>
              <p className="mt-2 text-[15px] leading-[1.55] text-nevoa">{t.texto}</p>
              {t.site ? (
                <a href={t.site} target="_blank" rel="noopener noreferrer" className="-my-2 mt-2 inline-flex min-h-[44px] items-center gap-1.5 text-[14px] font-medium text-giz/80 transition-colors hover:text-anil">
                  Ver site <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" /><span className="sr-only"> de {t.nome} (abre em nova aba)</span>
                </a>
              ) : (
                <p className="mt-4 text-[14px] text-nevoa">Sistema interno, acesso só com login</p>
              )}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

/* Telas pequenas do painel de serviços: desenhadas à mão, sem moldura de navegador. */
function TelaSite() {
  return (
    <div className="w-full max-w-[300px] space-y-3" aria-hidden="true">
      <div className="rounded-[12px] border border-linha bg-breu p-4">
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-nevoa">Busca no Google</p>
        <p className="mt-2 text-[14px] font-medium text-anil">Sua empresa · Fortaleza</p>
        <p className="mt-1 text-[12px] leading-[1.5] text-nevoa">Aberto agora · Fale pelo WhatsApp</p>
      </div>
      <div className="rounded-[12px] border border-linha bg-breu p-4">
        <div className="h-2.5 w-3/4 rounded-full bg-giz/80" />
        <div className="mt-2 h-2.5 w-1/2 rounded-full bg-giz/30" />
        <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-[#25d366] px-3 py-1.5 text-[12px] font-semibold text-breu" style={{ animation: "lp-pulso 2.4s var(--ease-expo) infinite" }}>Chamar no WhatsApp</div>
      </div>
    </div>
  );
}

function TelaSistema() {
  const barras = [38, 62, 48, 80, 56, 92, 70];
  return (
    <div className="w-full max-w-[320px] rounded-[12px] border border-linha bg-breu p-4" aria-hidden="true">
      <div className="grid grid-cols-3 gap-2">
        {[["Em estoque", "34"], ["Vendidos", "12"], ["A receber", "R$ 8,4 mil"]].map(([r, v]) => (
          <div key={r} className="rounded-[8px] bg-breu-2 p-2.5"><p className="text-[10px] text-nevoa">{r}</p><p className="mt-1 text-[14px] font-medium text-giz">{v}</p></div>
        ))}
      </div>
      <div className="mt-4 flex h-[92px] items-end gap-2">
        {barras.map((b, i) => (
          <div key={i} className="flex-1 origin-bottom rounded-t-[4px] bg-royal" style={{ height: `${b}%`, animation: `lp-crescer 3.2s ${i * 0.12}s var(--ease-expo) infinite both` }} />
        ))}
      </div>
      <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.14em] text-nevoa">Exemplo ilustrativo</p>
    </div>
  );
}

function TelaLoja() {
  return (
    <div className="relative w-full max-w-[280px]" aria-hidden="true">
      <div className="rounded-[12px] border border-linha bg-breu p-3">
        <div className="overflow-hidden rounded-[8px]"><Img foto={FOTOS.lyre} sizes="280px" /></div>
        <div className="mt-3 flex items-center justify-between"><div className="h-2.5 w-24 rounded-full bg-giz/70" /><span className="text-[13px] font-medium text-giz">R$ 189,90</span></div>
        <div className="mt-3 rounded-full bg-royal py-2 text-center text-[12px] font-semibold text-white">Comprar</div>
      </div>
      <div className="absolute -bottom-4 right-0 flex items-center gap-2 rounded-full sm:-right-3 border border-linha bg-breu-2 px-3 py-2 text-[12px] font-medium text-giz shadow-[0_20px_40px_-20px_black]" style={{ animation: "lp-aviso 4s var(--ease-expo) infinite both" }}>
        <span className="grid h-5 w-5 place-items-center rounded-full bg-[#25d366] text-breu"><Check className="h-3 w-3" strokeWidth={3} /></span> Pix aprovado
      </div>
    </div>
  );
}

function TelaAutomacao() {
  const baloes = [
    { texto: "Qual o valor do Compass 2022?", cliente: true, atraso: 0 },
    { texto: "Está disponível! Te mando as fotos e o valor agora.", cliente: false, atraso: 0.7 },
    { texto: "Pode mandar", cliente: true, atraso: 1.4 },
  ];
  return (
    <div className="flex w-full max-w-[300px] flex-col gap-2.5" aria-hidden="true">
      {baloes.map((b) => (
        <p key={b.texto} style={{ animation: `lp-balao 6s ${b.atraso}s var(--ease-expo) infinite both` }}
          className={`w-fit max-w-[88%] rounded-[14px] px-3.5 py-2 text-[13px] font-medium ${b.cliente ? "ml-auto rounded-br-md bg-giz text-breu" : "rounded-bl-md bg-royal text-white"}`}>{b.texto}</p>
      ))}
      <p className="pl-1 font-mono text-[10px] uppercase tracking-[0.14em] text-nevoa">Respondido sozinho, com o estoque</p>
    </div>
  );
}

const SERVICOS: { etiqueta: string; pergunta: string; titulo: string; texto: string; fatos: [string, string][]; cta: string; nota: string; tela: ReactNode }[] = [
  {
    etiqueta: "Sites e landing pages", pergunta: "O cliente procura e não acha você?", titulo: "Um site que faz o cliente chamar você",
    texto: "Rápido no celular, fácil de achar no Google e com o WhatsApp a um toque em toda tela.",
    fatos: [["1 toque", "da página até o seu WhatsApp"], ["Celular", "pensado primeiro para a tela pequena"]],
    cta: "Quero um site", nota: "Feito para a TS Kite Center e a Amsterdam Advocacia.", tela: <TelaSite />,
  },
  {
    etiqueta: "Sistemas sob medida", pergunta: "Cada coisa anotada num lugar diferente?", titulo: "Um sistema só, do jeito que a sua empresa trabalha",
    texto: "Estoque, vendas, notas em PDF e quem está devendo, num lugar só. Cada pessoa da equipe vê o que precisa.",
    fatos: [["1 lugar", "para estoque, vendas e equipe"], ["Por pessoa", "cada um com o seu acesso"]],
    cta: "Quero um sistema", nota: "Feito para a Lopes Veículos e a Villa's Comunicação Visual.", tela: <TelaSistema />,
  },
  {
    etiqueta: "Lojas on-line", pergunta: "Vendendo só pelo direct?", titulo: "Uma loja sua, com Pix e cartão",
    texto: "Vitrine com carrinho e pagamento na própria loja, sem depender de marketplace nem de taxa por venda de plataforma.",
    fatos: [["Pix e cartão", "pagamento dentro da loja"], ["0", "marketplace no meio"]],
    cta: "Quero uma loja", nota: "Feito para a Lyre Store.", tela: <TelaLoja />,
  },
  {
    etiqueta: "Automações", pergunta: "A mesma pergunta o dia inteiro?", titulo: "O repetitivo sozinho, a equipe no que importa",
    texto: "Pergunta de preço no Instagram respondida na hora, com o dado certo do seu estoque, até fora do expediente.",
    fatos: [["24h", "respondendo no Instagram"], ["0", "copia e cola de preço"]],
    cta: "Quero automatizar", nota: "Feito para a Lopes Veículos.", tela: <TelaAutomacao />,
  },
];

function PainelServico({ s, i, total }: { s: (typeof SERVICOS)[number]; i: number; total: number }) {
  return (
    <>
      <div className="flex flex-col justify-center">
        <Peca forma={i} />
        <p className="inline-flex w-fit items-center gap-2 rounded-[6px] border border-anil/40 lg:mt-8 bg-royal/15 px-2 py-1 text-[12px] font-medium text-anil">{s.etiqueta}</p>
        <p className="mt-4 text-[16px] text-nevoa">{s.pergunta}</p>
        <h3 className="mt-2 text-[clamp(1.8rem,2.6vw,2.4rem)] font-light leading-[1.1] tracking-[-0.035em] text-giz">{s.titulo}</h3>
        <div className="mt-8 hidden gap-1.5 lg:flex" aria-hidden="true">
          {Array.from({ length: total }, (_, n) => <span key={n} className={`h-[3px] w-6 rounded-full ${n === i ? "bg-anil" : "bg-white/15"}`} />)}
        </div>
      </div>
      <div className="relative flex min-h-[240px] items-center justify-center border-y border-linha py-8 lg:min-h-[300px] lg:border-x lg:border-y-0 lg:px-8">
        {["-left-[3px] -top-[3px]", "-right-[3px] -top-[3px]", "-left-[3px] -bottom-[3px]", "-right-[3px] -bottom-[3px]"].map((pos) => (
          <span key={pos} className={`absolute ${pos} hidden h-1.5 w-1.5 rounded-full bg-anil lg:block`} aria-hidden="true" />
        ))}
        {s.tela}
      </div>
      <div className="flex flex-col justify-center">
        <p className="text-[17px] leading-[1.5] text-giz/90 sm:text-[19px] sm:leading-[1.45]">{s.texto}</p>
        <div className="mt-8 grid grid-cols-2 gap-6 border-t border-linha pt-6">
          {s.fatos.map(([v, r]) => (
            <div key={r}><p className="text-[22px] font-light tracking-[-0.02em] text-giz">{v}</p><p className="mt-1 text-[12.5px] leading-[1.45] text-nevoa">{r}</p></div>
          ))}
        </div>
        <div className="mt-8"><Botao href={WHATSAPP} className="!min-h-[46px] !text-[14px]">{s.cta}</Botao></div>
        <p className="mt-4 text-[12.5px] text-nevoa">{s.nota}</p>
      </div>
    </>
  );
}

/** Tela 4: serviços num painel de três colunas. No computador fica preso e troca com a rolagem. */
function Servicos() {
  const [ativo, setAtivo] = useState(0);
  return (
    <section id="servicos" className="relative">
      <div className="mx-auto max-w-[1160px] px-5 pt-10 sm:px-8">
        <Rotulo data-revelar>O que eu faço</Rotulo>
        <h2 data-revelar className="lp-titulo mt-5">Tudo o que a sua empresa precisa <span className="text-nevoa">no digital</span></h2>
      </div>

      {/* Computador: um painel preso que troca de serviço com a rolagem. */}
      <div className="servicos-pin hidden lg:block">
        <div className="flex h-[100svh] flex-col items-center justify-center gap-6 px-8">
          <div className="mx-auto grid w-full max-w-[1160px] grid-cols-[1fr_1.15fr_1fr] gap-10 rounded-[22px] border border-linha bg-breu-2/50 px-10 py-12">
            {SERVICOS.map((s, i) => (
              <div key={s.etiqueta} className={`col-span-3 grid grid-cols-subgrid gap-10 [grid-area:1/1/2/4] transition-opacity duration-500 ${i === ativo ? "opacity-100" : "pointer-events-none opacity-0"}`} aria-hidden={i !== ativo}>
                <PainelServico s={s} i={i} total={SERVICOS.length} />
              </div>
            ))}
          </div>
          <SeletorDeServico ativo={ativo} />
        </div>
        <span className="sr-only" aria-live="polite">{SERVICOS[ativo].etiqueta}</span>
      </div>

      {/* Celular e tablet: um cartão por serviço. */}
      <div className="mx-auto mt-12 grid max-w-[1160px] gap-4 px-3 sm:px-8 lg:hidden">
        {SERVICOS.map((s, i) => (
          <article key={s.etiqueta} data-revelar className="grid grid-cols-[minmax(0,1fr)] gap-7 rounded-[20px] border border-linha bg-breu-2/60 p-5 sm:gap-8 sm:p-8">
            <PainelServico s={s} i={i} total={SERVICOS.length} />
          </article>
        ))}
      </div>
      <AtivoDoPin aoMudar={setAtivo} />
    </section>
  );
}

/** Liga a rolagem ao serviço ativo (só no computador). */
function AtivoDoPin({ aoMudar }: { aoMudar: (n: number) => void }) {
  useLayoutEffect(() => {
    const mm = gsap.matchMedia();
    mm.add("(min-width: 1024px) and (prefers-reduced-motion: no-preference)", () => {
      const st = ScrollTrigger.create({
        trigger: ".servicos-pin", start: "top top", end: `+=${SERVICOS.length * 70}%`, pin: true, refreshPriority: -1,
        onUpdate: (self) => aoMudar(Math.min(SERVICOS.length - 1, Math.floor(self.progress * SERVICOS.length))),
      });
      return () => st.kill();
    });
    return () => mm.revert();
  }, [aoMudar]);
  return null;
}

/** Botões para pular de serviço sem rolar (teclado e quem prefere menos movimento). */
function SeletorDeServico({ ativo }: { ativo: number }) {
  const ir = (n: number) => {
    const st = ScrollTrigger.getAll().find((t) => t.trigger === document.querySelector(".servicos-pin"));
    if (st) window.scrollTo({ top: st.start + ((st.end - st.start) * (n + 0.5)) / SERVICOS.length });
  };
  return (
    <div className="mx-auto flex w-full max-w-[1160px] gap-2">
      {SERVICOS.map((s, n) => (
        <button key={s.etiqueta} type="button" onClick={() => ir(n)} aria-pressed={n === ativo}
          className={`rounded-full border px-3.5 py-1.5 text-[13px] transition-colors ${n === ativo ? "border-anil/50 bg-royal/20 text-giz" : "border-linha text-nevoa hover:text-giz"}`}>{s.etiqueta}</button>
      ))}
    </div>
  );
}

const PASSOS: { titulo: string; texto: string; cartao: ReactNode }[] = [
  {
    titulo: "Conversa", texto: "Meia hora no WhatsApp ou numa chamada: como a sua empresa funciona hoje e onde ela trava.",
    cartao: (
      <div className="w-full max-w-[320px] space-y-2.5">
        <p className="w-fit max-w-[90%] rounded-[14px] rounded-bl-md bg-giz px-3.5 py-2 text-[13px] font-medium text-breu">Quero que o cliente veja o estoque e já chame no WhatsApp.</p>
        <p className="ml-auto w-fit rounded-[14px] rounded-br-md bg-royal px-3.5 py-2 text-[13px] font-medium text-white">Dá para fazer. Me conta como vocês vendem hoje?</p>
      </div>
    ),
  },
  {
    titulo: "Proposta por escrito", texto: "Você recebe o que vai ser feito, o prazo e o valor, tudo por escrito antes de começar.",
    cartao: (
      <div className="w-full max-w-[320px] rounded-[12px] border border-linha bg-breu p-4">
        <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-nevoa">Proposta · MF Services</p>
        {["Site com o estoque", "Painel da equipe", "Treinamento e suporte"].map((t) => (
          <p key={t} className="mt-3 flex items-center gap-2.5 text-[13.5px] text-giz"><span className="grid h-4 w-4 place-items-center rounded-full bg-royal"><Check className="h-2.5 w-2.5 text-white" strokeWidth={3.5} /></span>{t}</p>
        ))}
        <p className="mt-4 border-t border-linha pt-3 text-[12px] text-nevoa">Prazo e valor fechados</p>
      </div>
    ),
  },
  {
    titulo: "Construção com você junto", texto: "Você acompanha pelo celular e pede ajuste no caminho, sem esperar a entrega final para ver.",
    cartao: (
      <div className="w-full max-w-[320px] rounded-[12px] border border-linha bg-breu p-4">
        <div className="flex items-center justify-between text-[12.5px]"><span className="text-giz">Prévia no ar</span><span className="font-mono text-[11px] text-anil">link enviado</span></div>
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full w-[72%] rounded-full bg-royal" style={{ animation: "lp-carregar 3.5s var(--ease-expo) infinite both" }} /></div>
        <p className="mt-3 text-[12px] text-nevoa">"Pode trocar a foto do topo?" · feito</p>
      </div>
    ),
  },
  {
    titulo: "No ar, com suporte", texto: "Equipe treinada e o sistema funcionando. Depois da entrega, você continua falando direto comigo.",
    cartao: (
      <div className="flex w-full max-w-[320px] items-center gap-3 rounded-[12px] border border-linha bg-breu p-4">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-royal text-[12px] font-bold text-white">MF</span>
        <div><p className="text-[13.5px] font-medium text-giz">Matheus · MF Services</p><p className="text-[12px] text-nevoa">Responde pelo WhatsApp</p></div>
        <span className="ml-auto h-2 w-2 rounded-full bg-[#25d366] shadow-[0_0_8px_2px_#25d366]" />
      </div>
    ),
  },
];

/** Tela 5: como funciona, em quatro passos com a tela de cada um. */
function Processo() {
  return (
    <section id="processo" className="py-24 sm:py-32">
      <div className="mx-auto max-w-[1160px] px-5 sm:px-8">
        <Rotulo data-revelar>Como funciona</Rotulo>
        <h2 data-revelar className="lp-titulo mt-5">Do primeiro oi <span className="text-nevoa">ao sistema no ar</span></h2>
        <ol className="mt-14 border-t border-linha">
          {PASSOS.map((p, i) => (
            <li key={p.titulo} data-revelar className="grid grid-cols-[minmax(0,1fr)] items-center gap-8 border-b border-linha py-10 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:gap-14">
              <div className="relative flex min-h-[200px] items-center justify-center overflow-hidden rounded-[18px] border border-linha bg-breu-2 p-6">
                <span className="absolute left-4 top-4 font-mono text-[11px] text-nevoa">0{i + 1} / 0{PASSOS.length}</span>
                {p.cartao}
              </div>
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-nevoa">Passo 0{i + 1}</p>
                <h3 className="mt-3 text-[clamp(1.7rem,3vw,2.3rem)] font-light tracking-[-0.03em] text-giz">{p.titulo}</h3>
                <p className="mt-3 max-w-[28rem] text-[16px] leading-[1.6] text-nevoa">{p.texto}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/** Tela 6: chamada final com os blocos flutuando e o rodapé. */
function Final() {
  // No celular os blocos ficam nos cantos (acima e abaixo do texto); do sm para cima, em volta.
  const blocos: { pos: string; tam: number; tom: "azul" | "branco"; dur: number }[] = [
    { pos: "left-4 top-6 sm:left-[6%] sm:top-[12%]", tam: 64, tom: "branco", dur: 7 },
    { pos: "left-[12%] bottom-[18%] hidden sm:block", tam: 54, tom: "azul", dur: 9 },
    { pos: "right-5 top-10 sm:right-[8%] sm:top-[18%]", tam: 58, tom: "branco", dur: 8 },
    { pos: "right-6 bottom-6 sm:right-[14%] sm:bottom-[14%]", tam: 46, tom: "azul", dur: 10 },
    { pos: "left-[42%] top-[4%] hidden sm:block", tam: 34, tom: "azul", dur: 6 },
  ];
  return (
    <section id="contato">
      <div className="relative isolate overflow-hidden border-y border-linha py-28 sm:py-36">
        {blocos.map((b, i) => (
          <div key={i} className={`absolute -z-10 ${b.pos}`} style={{ animation: `lp-flutuar ${b.dur}s ease-in-out ${i * -1.3}s infinite` }}>
            <Cubo tamanho={b.tam} tom={b.tom} className="opacity-90 max-sm:h-auto max-sm:w-[clamp(34px,10vw,56px)]" />
          </div>
        ))}
        <div className="mx-auto max-w-[760px] px-5 text-center">
          <Rotulo data-revelar className="justify-center">Para quem quer sair do improviso</Rotulo>
          <h2 data-revelar className="mt-6 text-[clamp(2.4rem,6vw,4.4rem)] font-light leading-[1.04] tracking-[-0.045em] text-giz">Chega de cliente esperando resposta.</h2>
          <p data-revelar className="mx-auto mt-6 max-w-[32rem] text-[17px] leading-[1.6] text-nevoa">Me conta o que trava a sua empresa. Depois da conversa, você recebe a proposta por escrito, com prazo e valor.</p>
          <div data-revelar className="mx-auto mt-9 flex w-full max-w-[340px] flex-col gap-3 sm:w-auto sm:max-w-none sm:flex-row sm:flex-wrap sm:justify-center">
            <Botao href={WHATSAPP} className="justify-between sm:justify-start">Conversar no WhatsApp</Botao>
            <Botao href={PORTFOLIO} estilo="fantasma" externo={false} className="justify-between sm:justify-start">Ver o portfólio</Botao>
          </div>
        </div>
      </div>

      <footer className="mx-auto grid max-w-[1160px] gap-12 px-5 py-16 sm:px-8 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <img src="/lp/logo-topbar.png" alt="MF Services" width={799} height={135} loading="lazy" className="h-6 w-auto brightness-0 invert" />
          <p className="mt-5 max-w-[22rem] text-[19px] font-light leading-[1.4] tracking-[-0.01em] text-nevoa">Sites, sistemas e lojas on-line sob medida para empresas de Fortaleza e região.</p>
        </div>
        <nav aria-label="Páginas" className="flex flex-col gap-3 text-[15px]">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-nevoa/70">MF Services</p>
          <a href="#servicos" className="-my-1.5 w-fit py-1.5 text-giz/80 hover:text-giz">Serviços</a>
          <a href="#trabalhos" className="-my-1.5 w-fit py-1.5 text-giz/80 hover:text-giz">Trabalhos</a>
          <a href="#processo" className="-my-1.5 w-fit py-1.5 text-giz/80 hover:text-giz">Como funciona</a>
          <a href={PORTFOLIO} className="-my-1.5 w-fit py-1.5 text-giz/80 hover:text-giz">Portfólio</a>
        </nav>
        <div className="flex flex-col gap-3 text-[15px]">
          <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-nevoa/70">Contato</p>
          <a href={WHATSAPP} target="_blank" rel="noreferrer" className="-my-1.5 w-fit py-1.5 text-giz/80 hover:text-giz">WhatsApp (85) 99637-0080</a>
          <a href={INSTAGRAM} target="_blank" rel="noreferrer" className="-my-1.5 w-fit py-1.5 text-giz/80 hover:text-giz">Instagram @emefeservices</a>
          <p className="text-nevoa">Fortaleza, CE</p>
        </div>
        <p className="text-[13px] text-nevoa/60 md:col-span-3">© {new Date().getFullYear()} MF Services · Matheus Frota</p>
      </footer>
    </section>
  );
}

/** Página inicial do site (LP da MF Services). */
export default function Landing() {
  const raiz = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const anterior = document.title;
    document.title = "MF Services · Sites e sistemas sob medida";
    return () => { document.title = anterior; };
  }, []);

  // Rolagem suave com peso (Lenis) ligada ao GSAP; desligada para quem pede menos movimento.
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const l = new Lenis({ duration: 1.1, easing: (t) => 1 - Math.pow(1 - t, 4) });
    l.on("scroll", ScrollTrigger.update);
    const passo = (t: number) => l.raf(t * 1000);
    gsap.ticker.add(passo);
    gsap.ticker.lagSmoothing(0);
    const ancora = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest<HTMLAnchorElement>('a[href^="#"]');
      if (!a) return;
      e.preventDefault();
      l.scrollTo(a.getAttribute("href")!, { offset: -80 });
    };
    document.addEventListener("click", ancora);
    return () => { document.removeEventListener("click", ancora); gsap.ticker.remove(passo); gsap.ticker.lagSmoothing(500, 33); l.destroy(); };
  }, []);

  useLayoutEffect(() => {
    const el = raiz.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      gsap.set(el.querySelectorAll(".palavra"), { opacity: 1 });
      gsap.set(el.querySelectorAll(".frase"), { opacity: 1, position: "relative" });
      return;
    }
    const ctx = gsap.context(() => {
      gsap.from(".entra", { y: 40, opacity: 0, duration: 1.3, stagger: 0.1, ease: "expo.out", delay: 0.1 });
      // A parede de trabalhos se afasta devagar enquanto o topo sai da tela.
      gsap.to(".parede", { yPercent: -8, ease: "none", scrollTrigger: { trigger: "#inicio", start: "top top", end: "bottom top", scrub: true } });

      // A história fica presa: cada frase acende palavra por palavra e dá lugar à próxima.
      const frases = gsap.utils.toArray<HTMLElement>(".frase");
      const tl = gsap.timeline({ scrollTrigger: { trigger: ".historia", start: "top top", end: `+=${frases.length * 90}%`, pin: true, scrub: 0.6 } });
      frases.forEach((f, n) => {
        if (n > 0) tl.to(f, { opacity: 1, duration: 0.2 });
        tl.to(f.querySelectorAll(".palavra"), { opacity: 1, stagger: 0.06, duration: 0.3, ease: "none" });
        if (n < frases.length - 1) tl.to(f, { opacity: 0, y: -24, duration: 0.3, delay: 0.25 });
      });
      tl.to(".ondas", { yPercent: -10, duration: tl.duration(), ease: "none" }, 0);
      ScrollTrigger.refresh();

      gsap.utils.toArray<HTMLElement>("[data-revelar]").forEach((item) => {
        gsap.from(item, { y: 40, opacity: 0, duration: 1.1, ease: "expo.out", scrollTrigger: { trigger: item, start: "top 90%", once: true } });
      });
    }, el);
    return () => ctx.revert();
  }, []);

  return (
    <div ref={raiz} className="lp">
      <a href="#servicos" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-giz focus:px-4 focus:py-2 focus:text-breu">Pular para o conteúdo</a>
      <Cabecalho />
      <main>
        <Inicio />
        <Historia />
        <Trabalhos />
        <Servicos />
        <Processo />
        <Final />
      </main>
    </div>
  );
}
