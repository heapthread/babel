-- Makes rate_hit atomic per key (count-then-insert raced) and stops it deleting old rows on every call.
-- Old rows are cleaned only now and then (about 1 call in 50).
create or replace function public.rate_hit(p_key text, p_max int, p_window_sec int)
returns boolean
language plpgsql
set search_path = ''
as $$
declare n int;
begin
  perform pg_advisory_xact_lock(hashtext('babel.rate_hit.' || p_key));
  if random() < 0.02 then
    delete from public.rate_hits where at < now() - interval '2 hours';
  end if;
  select count(*) into n from public.rate_hits
    where key = p_key and at > now() - make_interval(secs => p_window_sec);
  if n >= p_max then return false; end if;
  insert into public.rate_hits (key) values (p_key);
  return true;
end;
$$;
revoke all on function public.rate_hit(text, int, int) from public, anon, authenticated;
grant execute on function public.rate_hit(text, int, int) to service_role;
