import { describe, expect, it } from "vitest";
import { executarOpenFinance } from "./openfinance.ts";

const DONO = "11111111-1111-4111-8111-111111111111";
const env = {
  CRON_SECRET: "cron-ficticio",
  FINANCAS_DONO_ID: DONO,
  VITE_SUPABASE_URL: "https://exemplo.supabase.co",
  VITE_SUPABASE_PUBLISHABLE_KEY: "chave-publica-ficticia",
  PLUGGY_CLIENT_ID: "id",
  PLUGGY_CLIENT_SECRET: "segredo-ficticio",
  SUPABASE_SERVICE_ROLE_KEY: "service-ficticia",
};

function resposta() {
  const r = { codigo: 0, corpo: undefined as unknown, headers: {} as Record<string, string> };
  const res = {
    setHeader(k: string, v: string) { r.headers[k] = v; },
    status(n: number) { r.codigo = n; return res; },
    json(v: unknown) { r.corpo = v; },
  };
  return { r, res };
}
const auth = (id: string | null) => ({
  getUser: async () => (id ? { data: { user: { id } }, error: null } : { data: { user: null }, error: new Error("x") }),
}) as never;

describe("executarOpenFinance", () => {
  it("recusa método, falta de autorização e cron errado", async () => {
    for (const [req, codigo] of [
      [{ method: "PUT", headers: {} }, 405],
      [{ method: "GET", headers: {} }, 401],
      [{ method: "GET", headers: { authorization: "Bearer outro" } }, 401],
    ] as const) {
      const { r, res } = resposta();
      await executarOpenFinance(req, res, { env });
      expect(r.codigo).toBe(codigo);
      expect(r.headers["Cache-Control"]).toBe("no-store");
    }
  });

  it("JWT de outro usuário não sincroniza os bancos do dono", async () => {
    const { r, res } = resposta();
    await executarOpenFinance({ method: "POST", headers: { authorization: "Bearer jwt" } }, res, { env, auth: auth("22222222-2222-4222-8222-222222222222") });
    expect(r.codigo).toBe(403);
    const sessao = resposta();
    await executarOpenFinance({ method: "POST", headers: { authorization: "Bearer jwt" } }, sessao.res, { env, auth: auth(null) });
    expect(sessao.r.codigo).toBe(401);
  });

  it("sem as chaves da Pluggy diz qual env falta, sem mostrar valor", async () => {
    const { r, res } = resposta();
    const semPluggy = { ...env, PLUGGY_CLIENT_SECRET: "" };
    await executarOpenFinance({ method: "POST", headers: { authorization: "Bearer jwt" } }, res, { env: semPluggy, auth: auth(DONO) });
    expect(r.codigo).toBe(503);
    expect(JSON.stringify(r.corpo)).toContain("PLUGGY_CLIENT_SECRET");
    expect(JSON.stringify(r.corpo)).not.toContain("service-ficticia");
  });
});
