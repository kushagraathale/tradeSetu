-- TradeSetu backend schema for Supabase (Postgres 15+).
-- Run once in the Supabase SQL editor, or with `supabase db push`.
--
-- Security model
--   * Every table has row-level security: a signed-in exporter reads and writes only their own rows.
--   * Verification status (status, exporter_id, verified_at) cannot be written by the browser.
--     Only verify_exporter() sets it, after re-running every licence check on the server.
--   * Changing a licence field after verification puts the exporter back to "unverified".
--   * Licence documents live in a private storage bucket, in a folder named after the user's id.

-- ---------------------------------------------------------------- reference data
-- Kept in step with js/data.js. Used by the server-side checks.

create table public.gst_states (code text primary key);
insert into public.gst_states (code) values
  ('19'), ('24'), ('27'), ('29'), ('32'), ('33'), ('36'), ('37'), ('07'), ('03'), ('09'), ('08');

create table public.products (
  id text primary key,
  licence_doc text -- document key the exporter must upload for this product, if any
);
insert into public.products (id, licence_doc) values
  ('spices', 'lic_FSSAI_licence'), ('basmati', 'lic_FSSAI_licence'), ('tees', null),
  ('pharma', 'lic_Drug_manufacturing_licence'), ('auto', null), ('shrimp', 'lic_EIC_approval'),
  ('tea', 'lic_FSSAI_licence'), ('textiles', null);

create table public.export_councils (name text primary key);
insert into public.export_councils (name) values
  ('Spices Board'), ('APEDA'), ('AEPC'), ('Pharmexcil'), ('EEPC India'), ('MPEDA'), ('Tea Board'), ('Texprocil'), ('FIEO');

create table public.ad_banks (name text primary key);
insert into public.ad_banks (name) values
  ('State Bank of India'), ('HDFC Bank'), ('ICICI Bank'), ('Axis Bank'), ('Bank of Baroda'),
  ('Kotak Mahindra Bank'), ('Punjab National Bank'), ('Yes Bank');

alter table public.gst_states enable row level security;
alter table public.products enable row level security;
alter table public.export_councils enable row level security;
alter table public.ad_banks enable row level security;
create policy "reference data is public" on public.gst_states for select using (true);
create policy "reference data is public" on public.products for select using (true);
create policy "reference data is public" on public.export_councils for select using (true);
create policy "reference data is public" on public.ad_banks for select using (true);

-- ---------------------------------------------------------------- exporters

create sequence public.exporter_number;

create table public.exporters (
  user_id     uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  company     text check (char_length(company) <= 200),
  pan         text check (char_length(pan) <= 10),
  iec         text check (char_length(iec) <= 10),
  gstin       text check (char_length(gstin) <= 15),
  email       text check (char_length(email) <= 254),
  phone       text check (char_length(phone) <= 20),
  dispatch    text check (char_length(dispatch) <= 40),
  address     text check (char_length(address) <= 500),
  epc         text check (char_length(epc) <= 80),
  rcmc_no     text check (char_length(rcmc_no) <= 60),
  rcmc_valid  date,
  bank        text check (char_length(bank) <= 80),
  adcode      text check (char_length(adcode) <= 14),
  products    text[] not null default '{}' check (cardinality(products) <= 20),
  docs        jsonb not null default '{}' check (jsonb_typeof(docs) = 'object' and pg_column_size(docs) < 16384),
  step        smallint not null default 0 check (step between 0 and 3),
  status      text not null default 'unverified' check (status in ('unverified', 'failed', 'listed')),
  exporter_id text unique,
  verified_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

alter table public.exporters enable row level security;
create policy "own exporter row: read" on public.exporters for select to authenticated using (user_id = (select auth.uid()));
create policy "own exporter row: create" on public.exporters for insert to authenticated with check (user_id = (select auth.uid()));
create policy "own exporter row: change" on public.exporters for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own exporter row: delete" on public.exporters for delete to authenticated using (user_id = (select auth.uid()));

-- The browser may write the form, never the verification result.
revoke insert, update on public.exporters from anon, authenticated;
grant insert (user_id, company, pan, iec, gstin, email, phone, dispatch, address, epc, rcmc_no, rcmc_valid, bank, adcode, products, docs, step)
  on public.exporters to authenticated;
-- user_id is included because an upsert rewrites every column it sends; the policy still pins it to auth.uid().
grant update (user_id, company, pan, iec, gstin, email, phone, dispatch, address, epc, rcmc_no, rcmc_valid, bank, adcode, products, docs, step)
  on public.exporters to authenticated;

-- Editing anything the checks depend on clears a previous result. verify_exporter() itself changes
-- status, so an update that sets a new status is left alone.
create function public.exporters_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if tg_op = 'UPDATE'
     and old.status <> 'unverified'
     and new.status is not distinct from old.status
     and (new.company, new.pan, new.iec, new.gstin, new.epc, new.rcmc_no, new.rcmc_valid, new.bank, new.adcode, new.products, new.docs)
         is distinct from
         (old.company, old.pan, old.iec, old.gstin, old.epc, old.rcmc_no, old.rcmc_valid, old.bank, old.adcode, old.products, old.docs) then
    new.status := 'unverified';
    new.verified_at := null;
  end if;
  return new;
end $$;
create trigger exporters_touch before insert or update on public.exporters
  for each row execute function public.exporters_touch();

-- ---------------------------------------------------------------- conversations

create table public.threads (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  importer_id text not null check (char_length(importer_id) <= 80),
  unread      boolean not null default false,
  updated_at  timestamptz not null default now(),
  primary key (user_id, importer_id)
);

create table public.messages (
  id          uuid primary key,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  importer_id text not null check (char_length(importer_id) <= 80),
  sender      text not null check (sender in ('me', 'them', 'sys')),
  subject     text check (char_length(subject) <= 300),
  body        text not null check (char_length(body) <= 10000),
  attach      boolean not null default false,
  auto_reply  boolean not null default false,
  pay_id      text check (char_length(pay_id) <= 40),
  sent_at     timestamptz not null default now(),
  foreign key (user_id, importer_id) references public.threads (user_id, importer_id) on delete cascade
);
create index messages_thread on public.messages (user_id, importer_id, sent_at);

-- ---------------------------------------------------------------- payments (sandbox)

create table public.payment_requests (
  id          text not null check (char_length(id) <= 40),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  importer_id text not null check (char_length(importer_id) <= 80),
  method      text not null check (char_length(method) <= 20),
  product_id  text check (char_length(product_id) <= 40),
  currency    text not null check (currency ~ '^[A-Z]{3}$'),
  amount      numeric(14, 2) not null check (amount > 0),
  incoterm    text check (char_length(incoterm) <= 10),
  advance     numeric(5, 2) check (advance between 0 and 100),
  invoice     text check (char_length(invoice) <= 60),
  terms       text check (char_length(terms) <= 2000),
  status      text not null check (status in ('awaiting', 'lc', 'paid', 'cancelled')),
  link        text check (char_length(link) <= 300),
  events      jsonb not null default '[]' check (jsonb_typeof(events) = 'array' and pg_column_size(events) < 16384),
  created_at  timestamptz not null default now(),
  primary key (user_id, id)
);

-- ---------------------------------------------------------------- saved views and preferences

create table public.preferences (
  user_id          uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  theme            text check (theme in ('light', 'dark')),
  lang             text not null default 'en' check (lang in ('en', 'hi', 'mr')),
  imp_view         text not null default 'grid' check (imp_view in ('grid', 'list', 'map')),
  money            jsonb not null default '{"cur":"INR","unit":"ship"}',
  shortlist        text[] not null default '{}' check (cardinality(shortlist) <= 200),
  market_shortlist text[] not null default '{}' check (cardinality(market_shortlist) <= 200),
  scenarios        jsonb not null default '[]' check (case when jsonb_typeof(scenarios) = 'array' then jsonb_array_length(scenarios) <= 8 else false end),
  updated_at       timestamptz not null default now()
);

-- Owner-only access for the per-user tables.
do $$
declare t text;
begin
  foreach t in array array['threads', 'messages', 'payment_requests', 'preferences'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "own rows" on public.%I for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- API access
-- Newer Supabase projects don't expose new tables to the API roles automatically, so grant exactly
-- what the app uses. Row-level security above still limits every signed-in user to their own rows.
grant usage on schema public to anon, authenticated;
grant select on public.gst_states, public.products, public.export_councils, public.ad_banks to anon, authenticated;
grant select, delete on public.exporters to authenticated; -- insert/update are column-limited above
grant select, insert, update, delete on public.threads, public.messages, public.payment_requests, public.preferences to authenticated;

-- ---------------------------------------------------------------- licence documents

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('licence-docs', 'licence-docs', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png', 'image/webp']);

-- Files go in <user id>/<document key>/<file name>; only the owner can see or change them.
create policy "licence docs: owner read" on storage.objects for select to authenticated
  using (bucket_id = 'licence-docs' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "licence docs: owner upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'licence-docs' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "licence docs: owner replace" on storage.objects for update to authenticated
  using (bucket_id = 'licence-docs' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "licence docs: owner delete" on storage.objects for delete to authenticated
  using (bucket_id = 'licence-docs' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- ---------------------------------------------------------------- verification

-- GSTIN check digit (same algorithm as js/engine.js).
create function public.gstin_check_digit(first14 text) returns text
language plpgsql immutable set search_path = '' as $$
declare
  chars constant text := '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  total int := 0;
  v int;
begin
  for i in 1..14 loop
    v := (position(substr(first14, i, 1) in chars) - 1) * (case when i % 2 = 0 then 2 else 1 end);
    total := total + v / 36 + v % 36;
  end loop;
  return substr(chars, ((36 - total % 36) % 36) + 1, 1);
end $$;

-- Re-runs every check on the server and records the result. Returns one row per check, in display order.
-- Prototype limits: the checks are format and consistency rules plus uploaded files. A live build would
-- call the DGFT IEC, GSTN and ICEGATE services and a real denied-party screening provider here.
create function public.verify_exporter()
returns table (key text, ok boolean, detail text)
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  e public.exporters;
  pan_ok boolean; iec_ok boolean; gst_ok boolean; rcmc_ok boolean; ad_ok boolean; docs_ok boolean;
  required text[];
  missing text[];
  all_ok boolean;
begin
  if uid is null then
    raise exception 'Sign in to verify' using errcode = '28000';
  end if;
  select * into e from public.exporters x where x.user_id = uid for update;
  if not found then
    raise exception 'Fill in your business details first' using errcode = 'P0002';
  end if;

  pan_ok  := coalesce(e.pan ~ '^[A-Z]{3}[ABCFGHLJPT][A-Z][0-9]{4}[A-Z]$', false);
  iec_ok  := coalesce(e.iec ~ '^[A-Z0-9]{10}$' and e.iec = e.pan, false);
  gst_ok  := coalesce(e.gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$'
               and public.gstin_check_digit(left(e.gstin, 14)) = right(e.gstin, 1)
               and substr(e.gstin, 3, 10) = e.pan
               and exists (select 1 from public.gst_states s where s.code = left(e.gstin, 2)), false);
  rcmc_ok := coalesce(exists (select 1 from public.export_councils c where c.name = e.epc)
               and e.rcmc_no ~* '^[A-Z0-9/-]{6,}$' and e.rcmc_valid > current_date, false);
  ad_ok   := coalesce(exists (select 1 from public.ad_banks b where b.name = e.bank) and e.adcode ~ '^[0-9]{14}$', false);

  -- Every required document must exist in storage, not just be named in the form.
  select array['iec', 'gst', 'rcmc', 'ad'] || coalesce(array_agg(distinct p.licence_doc) filter (where p.licence_doc is not null), '{}')
    into required
    from public.products p where p.id = any (e.products);
  select coalesce(array_agg(r), '{}') into missing
    from unnest(required) r
    where not exists (
      select 1 from storage.objects o
      where o.bucket_id = 'licence-docs' and starts_with(o.name, uid::text || '/' || r || '/')
    );
  docs_ok := cardinality(e.products) > 0 and cardinality(missing) = 0
             and not exists (select 1 from unnest(e.products) pid where pid not in (select id from public.products));

  all_ok := pan_ok and iec_ok and gst_ok and rcmc_ok and ad_ok and docs_ok;
  update public.exporters x set
    status = case when all_ok then 'listed' else 'failed' end,
    verified_at = case when all_ok then now() else null end,
    exporter_id = case when all_ok then coalesce(x.exporter_id, 'TS-EXP-' || lpad(nextval('public.exporter_number')::text, 5, '0')) else x.exporter_id end
  where x.user_id = uid;

  return query values
    ('pan', pan_ok, case when pan_ok then e.pan else 'PAN is not in a valid format' end),
    ('iec', iec_ok, case when iec_ok then 'IEC ' || e.iec || ' active' else 'IEC does not match PAN' end),
    ('gstin', gst_ok, case when gst_ok then e.gstin || ' · check digit ' || right(e.gstin, 1) || ' correct' else 'GSTIN failed validation' end),
    ('rcmc', rcmc_ok, coalesce(e.rcmc_no, '—') || ' · valid until ' || coalesce(to_char(e.rcmc_valid, 'Mon YYYY'), '—')),
    ('adcode', ad_ok, case when coalesce(e.adcode, '') = '' then 'Missing AD code' else 'AD code ' || e.adcode end),
    ('docs', docs_ok, case when cardinality(e.products) = 0 then 'Pick at least one product'
                           when cardinality(missing) = 0 then cardinality(required) || ' documents received'
                           else 'Missing: ' || array_to_string(missing, ', ') end),
    ('screening', true, 'No matches found (sandbox)');
end $$;

revoke execute on function public.verify_exporter() from public, anon;
grant execute on function public.verify_exporter() to authenticated;

-- Deleting an account's data (the app's "Reset demo" when signed in). Storage files are removed by the app.
create function public.reset_my_data() returns void
language sql security invoker set search_path = '' as $$
  delete from public.payment_requests where user_id = auth.uid();
  delete from public.threads where user_id = auth.uid();
  delete from public.preferences where user_id = auth.uid();
  delete from public.exporters where user_id = auth.uid();
$$;
revoke execute on function public.reset_my_data() from public, anon;
grant execute on function public.reset_my_data() to authenticated;
