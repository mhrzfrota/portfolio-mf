import { addDaysToInputDate, getCardDate, type WalletCard } from "./wallet.ts";

// O pulso do mês: quanto entrou, quanto saiu, os últimos 7 dias e quanto ainda
// dá para gastar por dia sem furar a meta de guardar. Só conta o que é gasto ou
// renda de verdade: transferência entre contas do dono, pagamento de fatura e
// investimento ficam de fora (vêm marcados pelo Open Finance em `kind`).

type Tipo = "normal" | "transfer" | "card_payment" | "investment" | "refund";
type Cartao = WalletCard & { kind?: Tipo };

export interface Janela {
  entrou: number;
  saiu: number;
}

export interface Pulso {
  mes: Janela & { saldo: number };
  hoje: Janela;
  semana: Janela & { semanaAnterior: number; variacao: number | null };
  guardado: { aplicado: number; resgatado: number; liquido: number; meta: number };
  ritmo: {
    diasPassados: number;
    diasRestantes: number;
    mediaDia: number;
    projecaoMes: number;
    podeGastarDia: number | null;
    folga: number;
  };
  topSemana: { categoria: string; valor: number }[];
}

const centavos = (valor: number) => Math.round(valor * 100) / 100;

function tipo(card: Cartao): Tipo {
  return card.kind ?? "normal";
}

/** Gasto líquido: despesas menos estornos de cartão. Dívida conta como saída (é o que já se assumiu pagar). */
function janela(cards: Cartao[], de: string, ate: string): Janela {
  let entrou = 0;
  let saiu = 0;
  for (const card of cards) {
    const data = getCardDate(card);
    if (data < de || data > ate) continue;
    const k = tipo(card);
    if (k === "refund") saiu -= card.amount;
    else if (k !== "normal") continue;
    else if (card.column === "income") entrou += card.amount;
    else saiu += card.amount;
  }
  return { entrou: centavos(entrou), saiu: centavos(Math.max(0, saiu)) };
}

function diasNoMes(monthKey: string): number {
  const [ano, mes] = monthKey.split("-").map(Number);
  return new Date(ano, mes, 0).getDate();
}

export function calcularPulso(
  cards: Cartao[],
  { hoje, meta = 0 }: { hoje: string; meta?: number }
): Pulso {
  const monthKey = hoje.slice(0, 7);
  const inicioMes = `${monthKey}-01`;
  const fimMes = `${monthKey}-${String(diasNoMes(monthKey)).padStart(2, "0")}`;
  const diasPassados = Number(hoje.slice(8, 10));
  const diasRestantes = diasNoMes(monthKey) - diasPassados + 1; // hoje ainda conta

  // Até hoje: o que é futuro (salário agendado, parcela) entra só na projeção de saldo.
  const mesAteHoje = janela(cards, inicioMes, hoje);
  const mesInteiro = janela(cards, inicioMes, fimMes);
  const semana = janela(cards, addDaysToInputDate(hoje, -6), hoje);
  const anterior = janela(cards, addDaysToInputDate(hoje, -13), addDaysToInputDate(hoje, -7));

  let aplicado = 0;
  let resgatado = 0;
  for (const card of cards) {
    if (tipo(card) !== "investment") continue;
    const data = getCardDate(card);
    if (data < inicioMes || data > hoje) continue;
    if (card.column === "income") resgatado += card.amount;
    else aplicado += card.amount;
  }

  const gastoFuturo = centavos(mesInteiro.saiu - mesAteHoje.saiu);
  const mediaDia = diasPassados > 0 ? mesAteHoje.saiu / diasPassados : 0;
  const projecaoMes = mesAteHoje.saiu + mediaDia * (diasRestantes - 1) + gastoFuturo;
  // Folga: o que entrou no mês (inclui o que ainda vai cair) menos o que já saiu,
  // o que já está agendado e a meta de guardar descontada do que já foi guardado.
  const faltaGuardar = Math.max(0, meta - (aplicado - resgatado));
  const folga = mesInteiro.entrou - mesInteiro.saiu - faltaGuardar;
  const podeGastarDia = mesInteiro.entrou > 0 ? Math.max(0, folga) / diasRestantes : null;

  const porCategoria = new Map<string, number>();
  for (const card of cards) {
    const data = getCardDate(card);
    if (tipo(card) !== "normal" || card.column !== "expense") continue;
    if (data < addDaysToInputDate(hoje, -6) || data > hoje) continue;
    const categoria = card.category ?? "Outros";
    porCategoria.set(categoria, (porCategoria.get(categoria) ?? 0) + card.amount);
  }

  return {
    mes: { ...mesAteHoje, saldo: centavos(mesAteHoje.entrou - mesAteHoje.saiu) },
    hoje: janela(cards, hoje, hoje),
    semana: {
      ...semana,
      semanaAnterior: anterior.saiu,
      variacao: anterior.saiu > 0 ? centavos((semana.saiu / anterior.saiu - 1) * 100) : null,
    },
    guardado: {
      aplicado: centavos(aplicado),
      resgatado: centavos(resgatado),
      liquido: centavos(aplicado - resgatado),
      meta,
    },
    ritmo: {
      diasPassados,
      diasRestantes,
      mediaDia: centavos(mediaDia),
      projecaoMes: centavos(projecaoMes),
      podeGastarDia: podeGastarDia === null ? null : centavos(podeGastarDia),
      folga: centavos(folga),
    },
    topSemana: [...porCategoria.entries()]
      .map(([categoria, valor]) => ({ categoria, valor: centavos(valor) }))
      .sort((a, b) => b.valor - a.valor)
      .slice(0, 4),
  };
}
