-- Open Finance: o card do banco que o dono não editou passa a acompanhar a leitura
-- nova (título com o nome da outra ponta do PIX, categoria, chave da loja).
-- Reaplicável. Rode depois da 0011.
begin;

create or replace function public.frtcash_apply_bank_sync(
  p_user_id uuid, p_link_id uuid, p_started_at timestamptz, p_item_id text, p_vault text,
  p_de date, p_ate date, p_accounts jsonb, p_investments jsonb, p_cards jsonb, p_removals jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_link public.frtcash_bank_links%rowtype;
  v_card record;
  v_novo boolean;
  v_novos integer := 0;
  v_atualizados integer := 0;
  v_removidos integer := 0;
begin
  select * into v_link from public.frtcash_bank_links
  where id = p_link_id and user_id = p_user_id and item_id = p_item_id and vault = p_vault
    and sync_started_at = p_started_at
  for update;
  if not found then
    raise exception using errcode = '55000', message = 'A sincronização deste banco expirou.';
  end if;
  if jsonb_typeof(p_accounts) <> 'array' or jsonb_typeof(p_investments) <> 'array'
    or jsonb_typeof(p_cards) <> 'array' or jsonb_typeof(p_removals) <> 'array' then
    raise exception using errcode = '22023', message = 'Dados de sincronização inválidos.';
  end if;

  -- Contas: as que a Pluggy não devolveu mais saem; o resto é atualizado.
  delete from public.frtcash_bank_accounts a
  where a.link_id = p_link_id
    and a.id not in (select x.id from jsonb_to_recordset(p_accounts) as x(id text));
  insert into public.frtcash_bank_accounts as a (
    id, user_id, link_id, type, subtype, name, number, balance, credit_limit, available_credit, bill_due_date, bill_close_date
  )
  select x.id, p_user_id, p_link_id, x.type, x.subtype, left(x.name, 120), x.number, coalesce(x.balance, 0),
    x.credit_limit, x.available_credit, x.bill_due_date, x.bill_close_date
  from jsonb_to_recordset(p_accounts) as x(
    id text, type text, subtype text, name text, number text, balance numeric, credit_limit numeric,
    available_credit numeric, bill_due_date date, bill_close_date date
  )
  on conflict (id) do update set
    link_id = excluded.link_id, type = excluded.type, subtype = excluded.subtype, name = excluded.name,
    number = excluded.number, balance = excluded.balance, credit_limit = excluded.credit_limit,
    available_credit = excluded.available_credit, bill_due_date = excluded.bill_due_date,
    bill_close_date = excluded.bill_close_date
  where a.user_id = p_user_id;

  delete from public.frtcash_bank_investments i
  where i.link_id = p_link_id
    and i.id not in (select x.id from jsonb_to_recordset(p_investments) as x(id text));
  insert into public.frtcash_bank_investments as i (id, user_id, link_id, name, type, balance)
  select x.id, p_user_id, p_link_id, left(x.name, 120), x.type, coalesce(x.balance, 0)
  from jsonb_to_recordset(p_investments) as x(id text, name text, type text, balance numeric)
  on conflict (id) do update set link_id = excluded.link_id, name = excluded.name, type = excluded.type,
    balance = excluded.balance
  where i.user_id = p_user_id;

  -- Remoções da janela: só Open Finance, das contas deste vínculo, dentro da janela.
  delete from public.frtcash_cards c
  using jsonb_array_elements_text(p_removals) as r(id)
  where c.id = r.id and c.user_id = p_user_id and c.source = 'openfinance'
    and c.owner_edited_at is null
    and c.occurred_at between p_de and p_ate
    and c.bank_account_id in (select a.id from public.frtcash_bank_accounts a where a.link_id = p_link_id);
  get diagnostics v_removidos = row_count;

  for v_card in
    select * from jsonb_to_recordset(p_cards) as x(
      id text, fitid text, kind text, column_id text, title text, amount numeric, occurred_at date,
      category text, income_source text, pending boolean, bank_account_id text, card_label text,
      merchant_key text, match_id text, prior_fitid text
    )
  loop
    if v_card.fitid is null or v_card.fitid !~ '^of:' or v_card.id is null or v_card.id !~ '^of-' then
      raise exception using errcode = '22023', message = 'Lançamento do Open Finance inválido.';
    end if;

    -- Conciliação (Apple Pay ou renovação): o card existente ganha o fitid novo.
    if v_card.match_id is not null then
      update public.frtcash_cards c set
        fitid = v_card.fitid, bank_account_id = v_card.bank_account_id, pending = coalesce(v_card.pending, false),
        kind = case when c.source = 'openfinance' then v_card.kind else c.kind end
      where c.id = v_card.match_id and c.user_id = p_user_id and c.source in ('apple_pay', 'openfinance')
        and c.fitid is not distinct from v_card.prior_fitid;
      if found then
        v_atualizados := v_atualizados + 1;
        continue;
      end if;
    end if;

    -- O id vem da transação. Se ele já é de outro card (conciliado com outro fitid),
    -- o card novo ganha um sufixo em vez de falhar na chave primária.
    if exists (
      select 1 from public.frtcash_cards c
      where c.id = v_card.id and c.fitid is distinct from v_card.fitid
    ) then
      v_card.id := v_card.id || '-' || substr(md5(v_card.fitid || clock_timestamp()::text), 1, 8);
    end if;

    v_novo := null;
    insert into public.frtcash_cards as c (
      id, user_id, title, amount, column_id, occurred_at, category, income_source, vault, fitid, source,
      kind, pending, bank_account_id, card_label, merchant_key
    ) values (
      v_card.id, p_user_id, left(v_card.title, 120), v_card.amount, v_card.column_id, v_card.occurred_at,
      v_card.category, v_card.income_source, p_vault, v_card.fitid, 'openfinance', coalesce(v_card.kind, 'normal'),
      coalesce(v_card.pending, false), v_card.bank_account_id, left(v_card.card_label, 120), v_card.merchant_key
    )
    on conflict (user_id, fitid) do update set
      amount = excluded.amount, occurred_at = excluded.occurred_at, pending = excluded.pending,
      bank_account_id = excluded.bank_account_id,
      -- Card do banco que o dono nunca editou acompanha a leitura nova (título com o nome
      -- da outra ponta do PIX, categoria e chave da loja). Editado pelo dono, fica como está.
      title = case when c.source = 'openfinance' and c.owner_edited_at is null then excluded.title else c.title end,
      category = case when c.source = 'openfinance' and c.owner_edited_at is null then excluded.category else c.category end,
      income_source = case when c.source = 'openfinance' and c.owner_edited_at is null then excluded.income_source else c.income_source end,
      merchant_key = case when c.source = 'openfinance' and c.owner_edited_at is null then excluded.merchant_key else c.merchant_key end,
      -- O tipo pode mudar quando a outra ponta de uma transferência chega depois.
      kind = case when c.source = 'openfinance' then excluded.kind else c.kind end,
      column_id = case when c.source = 'openfinance' and c.owner_edited_at is null then excluded.column_id else c.column_id end
    -- Só o que o banco mudou. Título, categoria e cofre continuam do jeito que o dono deixou.
    where c.source in ('openfinance', 'apple_pay')
      and (c.amount, c.occurred_at, c.pending, c.bank_account_id, c.kind, c.title, c.category, c.income_source, c.merchant_key)
        is distinct from (excluded.amount, excluded.occurred_at, excluded.pending, excluded.bank_account_id,
          case when c.source = 'openfinance' then excluded.kind else c.kind end,
          case when c.source = 'openfinance' and c.owner_edited_at is null then excluded.title else c.title end,
          case when c.source = 'openfinance' and c.owner_edited_at is null then excluded.category else c.category end,
          case when c.source = 'openfinance' and c.owner_edited_at is null then excluded.income_source else c.income_source end,
          case when c.source = 'openfinance' and c.owner_edited_at is null then excluded.merchant_key else c.merchant_key end)
    returning (xmax = 0) into v_novo;
    if v_novo then v_novos := v_novos + 1;
    elsif v_novo is not null then v_atualizados := v_atualizados + 1;
    end if;
  end loop;

  update public.frtcash_bank_links set last_sync_at = now(), last_error = null where id = p_link_id;
  return jsonb_build_object('novos', v_novos, 'atualizados', v_atualizados, 'removidos', v_removidos);
end;
$$;

revoke all on function public.frtcash_apply_bank_sync(uuid, uuid, timestamptz, text, text, date, date, jsonb, jsonb, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.frtcash_apply_bank_sync(uuid, uuid, timestamptz, text, text, date, date, jsonb, jsonb, jsonb, jsonb)
  to service_role;

commit;
