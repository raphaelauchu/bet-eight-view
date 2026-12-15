-- ===================== Connexions recentes -- correctif erreur HTTP 400 (15 decembre 2026) =====
-- get_my_sessions() (supabase/migrations/20261205_my_sessions.sql) renvoie une erreur HTTP 400 en
-- production : "structure of query does not match function result type" -- auth.sessions.
-- created_at et refreshed_at sont des timestamp SANS fuseau horaire alors que la fonction declare
-- `returns table (..., created_at timestamptz, refreshed_at timestamptz, ...)`. PostgreSQL refuse
-- ce type mismatch dans RETURN QUERY sans conversion explicite -- reproduit et confirme localement
-- (PG16, auth.sessions avec colonnes `timestamp`) avant ce correctif.
--
-- Meme signature, meme comportement (security definer, search_path fixe, revoke public/anon,
-- grant authenticated uniquement) -- uniquement des conversions explicites (::timestamptz,
-- ::text) ajoutees dans le SELECT. Remplace entierement la fonction (create or replace), ne
-- modifie PAS la migration du 5 decembre.

create or replace function public.get_my_sessions()
returns table (
  id uuid,
  created_at timestamptz,
  refreshed_at timestamptz,
  user_agent text,
  is_current boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_session_id uuid;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  begin
    v_session_id := (auth.jwt() ->> 'session_id')::uuid;
  exception when others then
    v_session_id := null;
  end;

  return query
  select s.id, s.created_at::timestamptz, s.refreshed_at::timestamptz, s.user_agent::text,
         (s.id = v_session_id) as is_current
  from auth.sessions s
  where s.user_id = v_uid
    and (s.not_after is null or s.not_after > now())
  order by s.refreshed_at desc nulls last, s.created_at desc;
end;
$$;

revoke all on function public.get_my_sessions() from public, anon;
grant execute on function public.get_my_sessions() to authenticated;
