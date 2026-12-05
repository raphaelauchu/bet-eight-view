-- ===================== Connexions recentes (src/SecurityPage.js) =====================
-- RPC get_my_sessions() : retourne UNIQUEMENT les sessions actives de auth.uid() -- jamais celles
-- d'un autre utilisateur. Alimente la section "Connexions recentes" de la page Connexion et
-- securite (tableau Date | Appareil + bouton "Se deconnecter sur tous les autres appareils").
--
-- Pas de ville ni d'adresse IP affichees cote client (demande explicite) -- cette fonction ne
-- renvoie meme pas la colonne `ip` de auth.sessions, pour qu'il soit impossible de l'exposer par
-- erreur plus tard en modifiant seulement le composant React. `user_agent` brut (illisible) est
-- converti en "Navigateur, systeme" cote client (src/SecurityPage.js:libellerAppareil), jamais
-- cote SQL -- plus simple a corriger/etendre sans redeployer de migration si de nouveaux
-- navigateurs/systemes doivent etre reconnus.
--
-- "Session courante" : auth.jwt() inclut la claim `session_id` du jeton d'acces en cours --
-- comparee a `id` pour marquer EXACTEMENT la session utilisee pour cet appel, sans heuristique.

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
  select s.id, s.created_at, s.refreshed_at, s.user_agent,
         (s.id = v_session_id) as is_current
  from auth.sessions s
  where s.user_id = v_uid
    and (s.not_after is null or s.not_after > now())
  order by s.refreshed_at desc nulls last, s.created_at desc;
end;
$$;

revoke all on function public.get_my_sessions() from public, anon;
grant execute on function public.get_my_sessions() to authenticated;
