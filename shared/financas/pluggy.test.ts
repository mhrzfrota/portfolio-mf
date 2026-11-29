import { describe, expect, it } from "vitest";
import { criarPluggy, ErroPluggy } from "./pluggy.ts";

const SEGREDO = "segredo-ficticio-123";
type Chamada = { url: string; chave: string | null };

function falsa(respostas: ((url: URL) => Response | undefined)[]) {
  const chamadas: Chamada[] = [];
  let auths = 0;
  const fetch = (async (entrada: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(entrada));
    chamadas.push({ url: url.pathname + url.search, chave: new Headers(init?.headers).get("X-API-KEY") });
    if (url.pathname === "/auth") {
      auths += 1;
      return Response.json({ apiKey: `chave-${auths}` });
    }
    for (const r of respostas) {
      const resposta = r(url);
      if (resposta) return resposta;
    }
    return new Response("{}", { status: 404 });
  }) as typeof globalThis.fetch;
  return { fetch, chamadas, auths: () => auths };
}

const tx = (id: string) => ({
  id, accountId: "acc-1", description: "Compra", amount: -10, date: "2026-11-20T12:00:00.000Z", type: "DEBIT", status: "POSTED",
});

describe("criarPluggy", () => {
  it("pagina o /v2/transactions pelo next até o fim", async () => {
    const f = falsa([
      (u) => u.pathname === "/v2/transactions" && !u.searchParams.get("after")
        ? Response.json({ results: [tx("a"), tx("b")], next: "?accountId=acc-1&dateFrom=2026-11-01&dateTo=2026-11-29&after=c1" })
        : undefined,
      (u) => u.searchParams.get("after") === "c1" ? Response.json({ results: [tx("c")], next: null }) : undefined,
    ]);
    const p = criarPluggy({ clientId: "id", clientSecret: SEGREDO, fetch: f.fetch });
    const r = await p.transacoes("acc-1", "2026-11-01", "2026-11-29");
    expect(r.map((t) => t.id)).toEqual(["a", "b", "c"]);
    expect(f.chamadas.filter((c) => c.url.startsWith("/v2")).every((c) => c.chave === "chave-1")).toBe(true);
    expect(f.chamadas[1].url).toBe("/v2/transactions?accountId=acc-1&dateFrom=2026-11-01&dateTo=2026-11-29");
  });

  it("autentica de novo quando a chave expira (401)", async () => {
    let primeira = true;
    const f = falsa([
      (u) => {
        if (u.pathname !== "/accounts") return undefined;
        if (primeira) {
          primeira = false;
          return new Response("{}", { status: 401 });
        }
        return Response.json({ results: [{ id: "acc-1", type: "BANK", name: "Conta", balance: 10 }], page: 1, totalPages: 1, total: 1 });
      },
    ]);
    const p = criarPluggy({ clientId: "id", clientSecret: SEGREDO, fetch: f.fetch });
    expect((await p.contas("item-1")).map((c) => c.id)).toEqual(["acc-1"]);
    expect(f.auths()).toBe(2);
  });

  it("erro em português sem o segredo", async () => {
    const fetch = (async () => new Response("{}", { status: 500 })) as typeof globalThis.fetch;
    const p = criarPluggy({ clientId: "id", clientSecret: SEGREDO, fetch });
    const erro = await p.item("item-1").catch((e: unknown) => e);
    expect(erro).toBeInstanceOf(ErroPluggy);
    expect(String((erro as Error).message)).not.toContain(SEGREDO);
    expect((erro as Error).message).toMatch(/Pluggy/);
  });

  it("aceita descrição vazia e fatura inexistente vira lista vazia", async () => {
    const f = falsa([
      (u) => u.pathname === "/v2/transactions" ? Response.json({ results: [{ ...tx("a"), description: "" }], next: null }) : undefined,
      (u) => u.pathname === "/bills" ? new Response("{}", { status: 403 }) : undefined,
    ]);
    const p = criarPluggy({ clientId: "id", clientSecret: SEGREDO, fetch: f.fetch });
    expect(await p.transacoes("acc-1", "2026-11-01", "2026-11-29")).toHaveLength(1);
    expect(await p.faturas("acc-1")).toEqual([]);
  });
});
