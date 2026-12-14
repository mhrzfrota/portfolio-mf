import { useState } from "react";
import { Calculator, RotateCcw } from "lucide-react";
import { formatBRL, formatDate } from "@shared/financas/wallet";
import {
  simularSaldo,
  valorAvulso,
  type PagamentoPrevisto,
} from "@shared/financas/simulacao";

export default function Simulador({
  saldo,
  itens,
  oculto,
}: {
  saldo: number | null;
  itens: PagamentoPrevisto[];
  oculto: boolean;
}) {
  const [marcados, marcar] = useState<string[]>([]);
  const [texto, digitar] = useState("");
  const avulso = valorAvulso(texto);
  const valores = itens
    .filter(item => marcados.includes(item.id))
    .map(item => item.valor);
  const resultado =
    avulso === null ? null : simularSaldo(saldo ?? 0, [...valores, avulso]);
  const restante = saldo !== null && resultado ? resultado.restante : null;

  return (
    <section
      id="simular-pagamentos"
      className="fc-panel fc-planner"
      aria-labelledby="fc-simular"
    >
      <div className="fc-heading">
        <Calculator size={21} />
        <h2 id="fc-simular">Se eu pagar…</h2>
      </div>
      <p className="fc-hint">Escolha os pagamentos para simular seu saldo.</p>
      <div className="fc-result" aria-live="polite" aria-atomic="true">
        <div>
          <small>Pagamentos escolhidos</small>
          <span>
            {resultado ? formatBRL(resultado.pagamentos) : "Valor inválido"}
          </span>
        </div>
        <div>
          <strong>
            {restante !== null && restante < 0
              ? "Faltariam"
              : "Sobraria na conta"}
          </strong>
          <b className={restante !== null && restante < 0 ? "fc-error" : ""}>
            {restante !== null ? formatBRL(Math.abs(restante)) : "Indisponível"}
          </b>
        </div>
      </div>
      {itens.length > 0 && (
        <fieldset className="fc-options">
          <legend className="sr-only">Pagamentos para simular</legend>
          {itens.map(item => (
            <label key={item.id} className="fc-option">
              <input
                type="checkbox"
                checked={marcados.includes(item.id)}
                onChange={e =>
                  marcar(
                    e.target.checked
                      ? [...marcados, item.id]
                      : marcados.filter(id => id !== item.id)
                  )
                }
              />
              <span className="min-w-0">
                <strong>{item.nome}</strong>
                <small>
                  {item.data
                    ? formatDate(item.data)
                    : "Sem vencimento informado"}
                </small>
              </span>
              <b>{formatBRL(item.valor)}</b>
            </label>
          ))}
        </fieldset>
      )}
      <label className="fc-input-label" htmlFor="fc-outro">
        Outro pagamento
      </label>
      <div className="fc-amount-input">
        <span>R$</span>
        <input
          id="fc-outro"
          type={oculto ? "password" : "text"}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0,00"
          value={texto}
          maxLength={18}
          onChange={e => digitar(e.target.value)}
          aria-invalid={avulso === null}
          aria-describedby={avulso === null ? "fc-erro" : undefined}
        />
      </div>
      {avulso === null && (
        <p id="fc-erro" className="fc-error">
          Use um valor como 150,50.
        </p>
      )}
      {saldo === null && (
        <p className="fc-hint">
          A estimativa precisa de saldo bancário neste cofre.
        </p>
      )}
      {(valores.length > 0 || texto !== "") && (
        <button
          type="button"
          className="fc-clear"
          onClick={() => {
            marcar([]);
            digitar("");
          }}
        >
          <RotateCcw size={14} /> Limpar simulação
        </button>
      )}
    </section>
  );
}
