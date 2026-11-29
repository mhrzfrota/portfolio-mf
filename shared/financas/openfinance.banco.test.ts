import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, beforeEach, expect, test } from "vitest";

const ler = (nome: string) => readFileSync(new URL(`../../supabase/migrations/${nome}`, import.meta.url), "utf8");
const m10 = ler("0010_financas.sql");
const m11 = ler("0011_openfinance.sql");
const m12 = ler("0012_openfinance_titulos.sql");
const dono = "11111111-1111-4111-8111-111111111111";
const outro = "22222222-2222-4222-8222-222222222222";
const db = new PGlite();
const localPgcrypto = /select n\.nspname into strict v_crypto_schema[\s\S]*?where e\.extname = 'pgcrypto';/;

beforeAll(async () => {
  await db.exec(`
    create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
    create schema auth; create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create schema extensions;
    grant usage on schema auth, public, extensions to anon, authenticated, service_role;
    create function extensions.gen_random_bytes(n int) returns bytea language sql volatile as $$
      select decode(string_agg(lpad(to_hex((random()*255)::int), 2, '0'), ''), 'hex') from generate_series(1,n) $$;
  `);
  await db.exec(m10.replace("create extension if not exists pgcrypto;", "").replace(localPgcrypto, "v_crypto_schema := 'extensions';"));
  await db.exec(m11);
  await db.exec(m11); // reaplicável
  await db.exec(m12);
  await db.exec(m12);
}, 30000);

beforeEach(async () => {
  await db.exec("truncate auth.users cascade");
  await db.query("insert into auth.users values ($1), ($2)", [dono, outro]);
});
afterAll(async () => { await db.close(); });

async function como<T>(papel: "authenticated" | "service_role", usuario: string | null, sql: string, args: unknown[] = []) {
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [usuario ?? ""]);
  await db.exec("set role " + papel);
  try {
    return (await db.query<T>(sql, args)).rows;
  } finally {
    await db.exec("reset role");
  }
}

async function vincular(usuario = dono) {
  const [l] = await como<{ id: string }>("authenticated", usuario,
    "insert into frtcash_bank_links (item_id, bank_name) values ('item-exemplo', 'Banco Exemplo') returning id");
  return l.id;
}
async function reservar(usuario = dono) {
  const [r] = await como<{ r: string | null }>("service_role", null, "select frtcash_claim_bank_sync($1)::text r", [usuario]);
  return r.r;
}
const conta = { id: "acc-1", type: "CREDIT", subtype: "CREDIT_CARD", name: "Cartão Exemplo", number: "1234", balance: 500,
  credit_limit: 2000, available_credit: 1500, bill_due_date: "2026-12-10", bill_close_date: "2026-12-03" };
function card(extra: Record<string, unknown> = {}) {
  return { id: "of-t1", fitid: "of:t1", kind: "normal", column_id: "expense", title: "Padaria", amount: 25,
    occurred_at: "2026-11-20", category: "Alimentação", income_source: null, pending: false, bank_account_id: "acc-1",
    card_label: "Cartão Exemplo", merchant_key: "padaria", ...extra };
}
async function aplicar(link: string, inicio: string, cards: unknown[], removals: string[] = [], accounts = [conta]) {
  const [r] = await como<{ r: { novos: number; atualizados: number; removidos: number } }>("service_role", null,
    `select frtcash_apply_bank_sync($1, $2, $3::timestamptz, 'item-exemplo', 'personal', '2026-10-01', '2026-11-30',
      $4::jsonb, '[]'::jsonb, $5::jsonb, $6::jsonb) r`,
    [dono, link, inicio, JSON.stringify(accounts), JSON.stringify(cards), JSON.stringify(removals)]);
  return r.r;
}

test("o dono cadastra o vínculo, mas não grava o estado da coleta nem as contas", async () => {
  const id = await vincular();
  await expect(como("authenticated", dono, "update frtcash_bank_links set last_sync_at = now() where id = $1", [id])).rejects.toThrow(/permission denied/);
  await expect(como("authenticated", dono, "update frtcash_bank_links set sync_started_at = now() where id = $1", [id])).rejects.toThrow(/permission denied/);
  await como("authenticated", dono, "update frtcash_bank_links set bank_name = 'Nubank' where id = $1", [id]);
  await expect(como("authenticated", dono, "insert into frtcash_bank_accounts (id, user_id, link_id, type, name) values ('x', $1, $2, 'BANK', 'x')", [dono, id])).rejects.toThrow(/permission denied/);
  await expect(como("authenticated", dono, "select frtcash_claim_bank_sync($1)", [dono])).rejects.toThrow(/permission denied/);
  expect(await como("authenticated", outro, "select * from frtcash_bank_links")).toEqual([]);
  await expect(como("authenticated", dono, "insert into frtcash_bank_links (item_id, bank_name) values ('item-exemplo', 'Repetido')")).rejects.toThrow(/duplicate|unique/);
});

test("a reserva impede duas sincronizações ao mesmo tempo", async () => {
  await vincular();
  const inicio = await reservar();
  expect(inicio).toBeTruthy();
  expect(await reservar()).toBeNull();
  await db.query("update frtcash_bank_links set sync_started_at = now() - interval '6 minutes'");
  expect(await reservar()).toBeTruthy();
});

test("aplica contas e lançamentos, atualiza só o que o banco mudou e remove o que sumiu", async () => {
  const link = await vincular();
  const inicio = (await reservar())!;
  expect(await aplicar(link, inicio, [card(), card({ id: "of-t2", fitid: "of:t2", title: "Mercado", merchant_key: "mercado" })]))
    .toEqual({ novos: 2, atualizados: 0, removidos: 0 });

  // O dono muda a categoria; o banco reenvia a mesma compra, agora postada e com outro valor.
  await como("authenticated", dono, "update frtcash_cards set category = 'Lazer' where id = 'of-t1'");
  expect(await aplicar(link, inicio, [card({ amount: 26, pending: false }), card({ id: "of-t2", fitid: "of:t2", title: "Mercado", merchant_key: "mercado" })]))
    .toEqual({ novos: 0, atualizados: 1, removidos: 0 });
  const [t1] = (await db.query<{ amount: string; category: string; source: string }>("select amount, category, source from frtcash_cards where id = 'of-t1'")).rows;
  expect(t1).toEqual({ amount: "26.00", category: "Lazer", source: "openfinance" });

  expect(await aplicar(link, inicio, [card({ amount: 26 })], ["of-t2"])).toEqual({ novos: 0, atualizados: 0, removidos: 1 });
  const [conta1] = (await db.query<{ balance: string; bill_due_date: string }>("select balance, bill_due_date::text from frtcash_bank_accounts")).rows;
  expect(conta1).toEqual({ balance: "500.00", bill_due_date: "2026-12-10" });
  const [l] = (await db.query<{ last_sync_at: string | null }>("select last_sync_at from frtcash_bank_links")).rows;
  expect(l.last_sync_at).not.toBeNull();
});

test("conciliação: o card do Apple Pay ganha o fitid e não duplica", async () => {
  const link = await vincular();
  const inicio = (await reservar())!;
  await db.query(`insert into frtcash_cards (id, user_id, title, amount, column_id, occurred_at, category, source)
    values ('ap-1', $1, 'Padaria do Bairro', 25, 'expense', '2026-11-20', 'Alimentação', 'apple_pay')`, [dono]);
  expect(await aplicar(link, inicio, [card({ match_id: "ap-1", prior_fitid: null })])).toEqual({ novos: 0, atualizados: 1, removidos: 0 });
  const linhas = (await db.query<{ id: string; fitid: string; title: string }>("select id, fitid, title from frtcash_cards")).rows;
  expect(linhas).toEqual([{ id: "ap-1", fitid: "of:t1", title: "Padaria do Bairro" }]);
  // Na próxima rodada a mesma transação cai no card conciliado pelo fitid.
  expect(await aplicar(link, inicio, [card()])).toEqual({ novos: 0, atualizados: 0, removidos: 0 });
});

test("reserva expirada ou de outro dono não grava", async () => {
  const link = await vincular();
  await reservar();
  await expect(aplicar(link, "2026-01-01T00:00:00Z", [card()])).rejects.toThrow(/expirou/);
  await expect(como("service_role", null,
    `select frtcash_apply_bank_sync($1, $2, now(), 'item-exemplo', 'personal', '2026-10-01', '2026-11-30', '[]', '[]', $3::jsonb, '[]')`,
    [dono, link, JSON.stringify([card({ fitid: "x:1" })])])).rejects.toThrow();
  await expect(db.query(`insert into frtcash_cards (id, user_id, title, amount, column_id, occurred_at, kind)
    values ('k', $1, 't', 1, 'expense', '2026-11-01', 'qualquer')`, [dono])).rejects.toThrow(/kind_check/);
});

test("edição do dono marca o card e impede a remoção, mesmo pedida na mesma rodada", async () => {
  const link = await vincular();
  const inicio = (await reservar())!;
  await aplicar(link, inicio, [card()]);
  await como("authenticated", dono, "update frtcash_cards set category = 'Lazer' where id = 'of-t1'");
  const [marcado] = (await db.query<{ owner_edited_at: string | null }>("select owner_edited_at from frtcash_cards where id = 'of-t1'")).rows;
  expect(marcado.owner_edited_at).not.toBeNull();
  expect(await aplicar(link, inicio, [], ["of-t1"])).toEqual({ novos: 0, atualizados: 0, removidos: 0 });
  // A sincronização (service role) não marca: pendente que vira postado continua removível.
  await aplicar(link, inicio, [card({ id: "of-t2", fitid: "of:t2", pending: true })]);
  await aplicar(link, inicio, [card({ id: "of-t2", fitid: "of:t2", pending: false })]);
  expect(await aplicar(link, inicio, [], ["of-t2"])).toEqual({ novos: 0, atualizados: 0, removidos: 1 });
});

test("o tipo muda quando a outra ponta da transferência chega depois", async () => {
  const link = await vincular();
  const inicio = (await reservar())!;
  await aplicar(link, inicio, [card({ title: "Pix enviado", merchant_key: "pix enviado" })]);
  expect(await aplicar(link, inicio, [card({ title: "Pix enviado", merchant_key: "pix enviado", kind: "transfer" })]))
    .toEqual({ novos: 0, atualizados: 1, removidos: 0 });
  const [l] = (await db.query<{ kind: string }>("select kind from frtcash_cards where id = 'of-t1'")).rows;
  expect(l.kind).toBe("transfer");
});

test("id da transação já usado por outro card não quebra a gravação", async () => {
  const link = await vincular();
  const inicio = (await reservar())!;
  await db.query(`insert into frtcash_cards (id, user_id, title, amount, column_id, occurred_at, source, fitid)
    values ('of-t1', $1, 'Outro', 25, 'expense', '2026-11-20', 'openfinance', 'of:outro')`, [dono]);
  expect(await aplicar(link, inicio, [card()])).toEqual({ novos: 1, atualizados: 0, removidos: 0 });
  const ids = (await db.query<{ id: string }>("select id from frtcash_cards where fitid = 'of:t1'")).rows;
  expect(ids[0].id).toMatch(/^of-t1-[0-9a-f]{8}$/);
});

test("0012: card não editado acompanha o título novo; editado fica", async () => {
  const link = await vincular();
  const inicio = (await reservar())!;
  await aplicar(link, inicio, [card({ title: "PIX enviado" }), card({ id: "of-t2", fitid: "of:t2", title: "PIX enviado" })]);
  await como("authenticated", dono, "update frtcash_cards set title = 'Meu nome' where id = 'of-t2'");
  expect(await aplicar(link, inicio, [card({ title: "Pix · Padaria" }), card({ id: "of-t2", fitid: "of:t2", title: "Pix · Outra" })]))
    .toEqual({ novos: 0, atualizados: 1, removidos: 0 });
  const linhas = (await db.query<{ id: string; title: string }>("select id, title from frtcash_cards order by id")).rows;
  expect(linhas).toEqual([{ id: "of-t1", title: "Pix · Padaria" }, { id: "of-t2", title: "Meu nome" }]);
});
