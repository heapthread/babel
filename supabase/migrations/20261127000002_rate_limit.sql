-- Rate limit for the claim function. Keys are salted hashes of the caller's address, never the address.
create table public.rate_hits (
  key text not null,
  at timestamptz not null default now()
);
create index rate_hits_by_key on public.rate_hits (key, at);
alter table public.rate_hits enable row level security;
revoke all on public.rate_hits from anon, authenticated;
grant select, insert, delete on public.rate_hits to service_role;

-- Records one hit and says whether the caller is still within p_max hits per p_window_sec.
create function public.rate_hit(p_key text, p_max int, p_window_sec int)
returns boolean
language plpgsql
set search_path = ''
as $$
declare n int;
begin
  -- Old rows of every key go; the longest window in use is one hour.
  delete from public.rate_hits where at < now() - interval '2 hours';
  select count(*) into n from public.rate_hits
    where key = p_key and at > now() - make_interval(secs => p_window_sec);
  if n >= p_max then return false; end if;
  insert into public.rate_hits (key) values (p_key);
  return true;
end;
$$;
revoke all on function public.rate_hit(text, int, int) from public, anon, authenticated;
grant execute on function public.rate_hit(text, int, int) to service_role;
