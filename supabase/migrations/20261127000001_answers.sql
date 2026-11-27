create table public.answers (
  id bigint generated always as identity primary key,
  puzzle_date date not null,
  text text not null check (char_length(text) <= 1000),
  picks jsonb not null, -- which options the answer chose, per rule
  hidden boolean not null default false, -- moderation: still "taken", not listed
  created_at timestamptz not null default now()
);
create index answers_by_day on public.answers (puzzle_date, id);

-- Browsers may only read visible answers. Only the Edge Function can write.
alter table public.answers enable row level security;
revoke all on public.answers from anon, authenticated;
grant select (id, puzzle_date, text, created_at) on public.answers to anon, authenticated;
create policy "read visible answers" on public.answers
  for select to anon, authenticated using (not hidden);
grant select, insert on public.answers to service_role;

-- Inserts only if no answer for that day arrived since the reuse check (else null).
create function public.claim_answer(p_date date, p_text text, p_picks jsonb, p_seen_max bigint)
returns bigint
language plpgsql
set search_path = ''
as $$
declare new_id bigint;
begin
  perform pg_advisory_xact_lock(hashtext('babel.claim_answer'));
  if (select coalesce(max(id), 0) from public.answers where puzzle_date = p_date) <> p_seen_max then
    return null;
  end if;
  insert into public.answers (puzzle_date, text, picks)
  values (p_date, p_text, p_picks) returning id into new_id;
  return new_id;
end;
$$;

revoke all on function public.claim_answer(date, text, jsonb, bigint) from public, anon, authenticated;
grant execute on function public.claim_answer(date, text, jsonb, bigint) to service_role;
