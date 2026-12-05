"""
betrics_analyse.py
------------------
Produit UN SEUL fichier Excel (betrics_analyse.xlsx) avec UNE SEULE FEUILLE d'analyse ("Analyse") :
une ligne par joueur et par match, contenant côte à côte

  1. les moyennes du JOUEUR avant ce match (tous ses matchs précédents de la saison)
  2. les moyennes de l'ADVERSAIRE avant ce match (tous ses matchs précédents de la saison)
  3. le RÉSULTAT réel du joueur dans ce match (tirs, buts, passes, points, points en avantage numérique)

Exemple de ligne : joueur à 2,0 min/match en avantage numérique, contre une équipe à 6,0 min/match
en désavantage numérique -> 2 points ce soir-là.

Aucune fuite d'information : les moyennes n'incluent JAMAIS le match de la ligne.
Continuité : les deux saisons sont enchaînées comme une seule série de 87 matchs (pas de remise à zéro).
Saisons : 2025-2026 (saison complète) et 2026-2027 (5 premiers matchs), chacune calculée séparément.

Sources : game logs patineurs MoneyPuck + API NHL (avantages numériques).
Les fichiers skaters_<saison>.csv et team_pk_<saison>.csv déjà présents sont réutilisés.

Usage :
  python betrics_analyse.py
"""

import io
import os
import re
import sys
import time
import zipfile

import pandas as pd
import requests
from openpyxl.styles import Alignment, PatternFill

PERIODES = [
    # (fichier MoneyPuck, libellé, nb de matchs retenus par joueur/équipe ; None = saison complète)
    (2025, "2025-2026", None),
    (2026, "2026-2027", 5),
]
FICHIER_SORTIE = "betrics_analyse.xlsx"

URL_SKATERS = "https://peter-tanner.com/moneypuck/downloads/seasonPlayersSummary/skaters/{saison}.zip"
MP_TO_NHL = {"L.A": "LAK", "N.J": "NJD", "S.J": "SJS", "T.B": "TBL"}

# colonnes MoneyPuck -> nom dans le fichier Excel
STATS_JOUEUR = {
    "icetime": "TOI_sec",
    "I_F_xGoals": "ixG",
    "I_F_shotsOnGoal": "tirs",
    "I_F_goals": "buts",
    "I_F_primaryAssists": "passes1",
    "I_F_secondaryAssists": "passes2",
    "I_F_points": "points",
    "I_F_highDangerShots": "tirsHD",
}
STATS_CONTRE = {
    "I_F_goals": "GA",
    "I_F_shotsOnGoal": "SA",
    "I_F_highDangerShots": "HDSA",
    "I_F_xGoals": "xGA",
}
COLONNES_REQUISES = ["playerId", "name", "gameId", "gameDate", "playerTeam", "opposingTeam",
                     "home_or_away", "situation", "position"] + list(STATS_JOUEUR)

SESSION = requests.Session()
SESSION.headers.update({"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0"})


# ---------------------------------------------------------------------------
# Game logs patineurs MoneyPuck (fichier local en priorité)
# ---------------------------------------------------------------------------
def charger_skaters(saison):
    fichier = f"skaters_{saison}.csv"
    if os.path.exists(fichier):
        print(f"  Lecture du fichier local {fichier}")
        df = pd.read_csv(fichier)
    else:
        print(f"  Téléchargement game logs patineurs {saison}-{saison + 1}...")
        df = None
        for essai in range(1, 4):
            try:
                r = SESSION.get(URL_SKATERS.format(saison=saison), timeout=(30, 300))
                r.raise_for_status()
                with zipfile.ZipFile(io.BytesIO(r.content)) as z:
                    df = pd.read_csv(z.open(z.namelist()[0]))
                break
            except (requests.RequestException, zipfile.BadZipFile) as err:
                print(f"    Essai {essai}/3 échoué : {type(err).__name__}")
                time.sleep(10 * essai)
        if df is None:
            sys.exit("Arrêt : site miroir indisponible. Réessaie plus tard.")
        df.to_csv(fichier, index=False)

    manquantes = [c for c in COLONNES_REQUISES if c not in df.columns]
    if manquantes:
        sys.exit(f"Arrêt : colonnes manquantes {manquantes}. Envoie cette sortie à Claude.")

    df = df.dropna(subset=["gameId", "playerId"]).copy()
    df["gameId"] = df["gameId"].astype("int64").astype(str)
    df["playerTeam"] = df["playerTeam"].replace(MP_TO_NHL)
    df["opposingTeam"] = df["opposingTeam"].replace(MP_TO_NHL)
    df["date"] = pd.to_datetime(df["gameDate"].astype(str).str[:8], format="%Y%m%d", errors="coerce")
    df = df[df["gameId"].str.len().eq(10) & df["gameId"].str[4:6].eq("02")]  # saison régulière

    debut, fin = df["date"].min(), df["date"].max()
    if pd.isna(debut) or not (pd.Timestamp(f"{saison}-09-01") <= debut <= pd.Timestamp(f"{saison}-12-31")):
        sys.exit(f"Arrêt : les dates ({debut} -> {fin}) ne correspondent pas à la saison {saison}-{saison + 1}.")
    print(f"  {df['gameId'].nunique()} matchs | {debut.date()} -> {fin.date()}")
    return df


# ---------------------------------------------------------------------------
# PP / PK par match (API NHL), cache team_pk_<saison>.csv
# ---------------------------------------------------------------------------
def get_json(url, essais=3):
    for i in range(essais):
        try:
            r = SESSION.get(url, timeout=30)
            r.raise_for_status()
            return r.json()
        except (requests.RequestException, ValueError):
            time.sleep(2 * (i + 1))
    return None


def pp_split(val):
    nums = re.findall(r"\d+", str(val))
    return (int(nums[0]), int(nums[1])) if len(nums) >= 2 else (0, 0)


def charger_pk(saison, gids):
    fichier = f"team_pk_{saison}.csv"
    cols = ["gameId", "team", "opp", "ppGoalsFor", "timesOnPP", "ppGoalsAgainst", "timesShorthanded"]
    cache = pd.read_csv(fichier, dtype={"gameId": str}) if os.path.exists(fichier) else pd.DataFrame(columns=cols)
    if "timesShorthanded" not in cache.columns:
        cache = pd.DataFrame(columns=cols)
    cache = cache[cols]

    a_faire = sorted(set(gids) - set(cache["gameId"].astype(str)))
    print(f"  PP/PK : {len(gids) - len(a_faire)} matchs en cache, {len(a_faire)} à interroger")
    rows, echecs = [], []
    for i, gid in enumerate(a_faire, 1):
        box = get_json(f"https://api-web.nhle.com/v1/gamecenter/{gid}/boxscore")
        rr = get_json(f"https://api-web.nhle.com/v1/gamecenter/{gid}/right-rail")
        pp = next((s for s in (rr or {}).get("teamGameStats", []) if s.get("category") == "powerPlay"), None)
        if not box or pp is None:
            echecs.append(gid)
            continue
        away, home = box["awayTeam"]["abbrev"], box["homeTeam"]["abbrev"]
        a_g, a_n = pp_split(pp.get("awayValue"))
        h_g, h_n = pp_split(pp.get("homeValue"))
        rows.append((gid, away, home, a_g, a_n, h_g, h_n))
        rows.append((gid, home, away, h_g, h_n, a_g, a_n))
        if i % 100 == 0:
            print(f"    {i}/{len(a_faire)} matchs traités")
        time.sleep(0.2)

    pk = pd.concat([cache, pd.DataFrame(rows, columns=cols)], ignore_index=True)
    pk["gameId"] = pk["gameId"].astype(str)
    pk.to_csv(fichier, index=False)
    if echecs:
        print(f"  ATTENTION : {len(echecs)} matchs sans données PP/PK : {echecs[:10]}")
    return pk


# ---------------------------------------------------------------------------
# Numérotation des matchs (1er, 2e, 3e... de chaque joueur / équipe)
# ---------------------------------------------------------------------------
def numeroter(df, cle):
    uniq = df[[cle, "gameId", "date"]].drop_duplicates([cle, "gameId"]).sort_values([cle, "date", "gameId"])
    uniq["numMatch"] = uniq.groupby(cle).cumcount() + 1
    return uniq[[cle, "gameId", "numMatch"]]


def pivot_situations(d, index, stats):
    """Une ligne par index, colonnes <stat>_all et <stat>_5on4."""
    morceaux = []
    for sit in ["all", "5on4"]:
        s = d[d["situation"] == sit].set_index(index)[list(stats)].rename(columns=stats)
        morceaux.append(s.add_suffix(f"_{sit}"))
    return pd.concat(morceaux, axis=1).reset_index()


# ---------------------------------------------------------------------------
# Joueurs : une ligne par joueur et par match
# ---------------------------------------------------------------------------
def lignes_joueurs(df, n_max, libelle):
    alls = df[df["situation"] == "all"]
    nums = numeroter(alls, "playerId")
    if n_max:
        nums = nums[nums["numMatch"] <= n_max]

    info = alls[["playerId", "gameId", "date", "name", "position", "playerTeam", "opposingTeam", "home_or_away"]] \
        .drop_duplicates(["playerId", "gameId"]).merge(nums, on=["playerId", "gameId"])
    stats = pivot_situations(df[df["situation"].isin(["all", "5on4"])], ["playerId", "gameId"], STATS_JOUEUR)

    out = info.merge(stats, on=["playerId", "gameId"], how="left")
    for col in [c for c in out.columns if c.endswith("_5on4")]:
        out[col] = out[col].fillna(0)  # pas de ligne 5on4 = 0 seconde en avantage numérique
    for sit in ["all", "5on4"]:
        pos = out.columns.get_loc(f"passes2_{sit}") + 1
        out.insert(pos, f"passes_{sit}", out[f"passes1_{sit}"] + out[f"passes2_{sit}"])
    out = out.rename(columns={"playerTeam": "team", "opposingTeam": "opp"})
    out["date"] = out["date"].dt.date
    out.insert(0, "periode", libelle)
    return out.sort_values(["date", "gameId", "team", "name"]).reset_index(drop=True)


# ---------------------------------------------------------------------------
# Équipes : une ligne par équipe et par match (stats accordées, méthode miroir)
# ---------------------------------------------------------------------------
def lignes_equipes(df, pk, n_max, libelle):
    alls = df[df["situation"] == "all"].rename(columns={"playerTeam": "team"})
    nums = numeroter(alls, "team")
    if n_max:
        nums = nums[nums["numMatch"] <= n_max]
    info = alls[["team", "gameId", "date", "opposingTeam", "home_or_away"]].drop_duplicates(["team", "gameId"]) \
        .merge(nums, on=["team", "gameId"]).rename(columns={"opposingTeam": "opp"})

    # Stats produites par les patineurs adverses = stats accordées par l'équipe
    contre = (df[df["situation"].isin(["all", "5on4"])]
              .groupby(["gameId", "opposingTeam", "situation"])[list(STATS_CONTRE) + ["icetime"]].sum()
              .reset_index().rename(columns={"opposingTeam": "team"}))
    contre["minutes"] = (contre["icetime"] / 5 / 60).round(2)  # temps de jeu de l'adversaire dans la situation
    stats = pivot_situations(contre, ["team", "gameId"], {"minutes": "minutes", **STATS_CONTRE})

    out = info.merge(stats, on=["team", "gameId"], how="left")
    adv_present = out["minutes_all"].notna()  # faux si les patineurs adverses manquent dans MoneyPuck
    for col in [c for c in out.columns if c.endswith("_5on4")]:
        out.loc[adv_present, col] = out.loc[adv_present, col].fillna(0)
    manquants = out.loc[~adv_present, ["gameId", "date", "team", "opp"]]
    for _, m in manquants.iterrows():
        print(f"  ATTENTION : patineurs de {m['opp']} absents de MoneyPuck pour le match {m['gameId']} "
              f"({m['date'].date()}) -> stats accordées par {m['team']} vides")
    out = out.merge(pk[["gameId", "team", "ppGoalsFor", "timesOnPP", "ppGoalsAgainst", "timesShorthanded"]],
                    on=["gameId", "team"], how="left")
    out["date"] = out["date"].dt.date
    out.insert(0, "periode", libelle)
    return out.sort_values(["date", "gameId", "team"]).reset_index(drop=True)


# ---------------------------------------------------------------------------
# Moyennes AVANT chaque match (cumul des matchs précédents de la saison, match courant exclu)
# ---------------------------------------------------------------------------
def cumul_precedent(d, cle, cols):
    # continuité entre les saisons : on ne repart PAS à zéro (82 matchs 2025-2026 + 5 matchs 2026-2027 = 87)
    d = d.sort_values([cle, "date", "gameId"]).copy()
    g = d.groupby(cle)
    for c in cols:
        d[f"avant_{c}"] = g[c].transform(lambda s: s.fillna(0).cumsum().shift(1, fill_value=0))
    d["avant_nb"] = g.cumcount()
    return d


def par60(num, temps_sec):
    return (num / temps_sec.where(temps_sec > 0) * 3600).round(3)


def construire_analyse(j, e):
    # --- Joueur ---
    cj = ["TOI_sec_all", "ixG_all", "buts_all", "passes_all", "tirs_all", "points_all",
          "TOI_sec_5on4", "ixG_5on4", "passes_5on4", "tirs_5on4", "points_5on4"]
    j = cumul_precedent(j, "playerId", cj)
    n = j["avant_nb"].where(j["avant_nb"] > 0)
    J = pd.DataFrame({
        "periode": j["periode"], "gameId": j["gameId"], "date": j["date"],
        "playerId": j["playerId"], "name": j["name"], "position": j["position"],
        "team": j["team"], "opp": j["opp"], "home_or_away": j["home_or_away"],
        "j_no": j["avant_nb"] + 1,
        "j_nb": j["avant_nb"],
        "j_toi_min": (j["avant_TOI_sec_all"] / n / 60).round(2),
        "j_ixg60": par60(j["avant_ixG_all"], j["avant_TOI_sec_all"]),
        "j_buts60": par60(j["avant_buts_all"], j["avant_TOI_sec_all"]),
        "j_gax60": par60(j["avant_buts_all"] - j["avant_ixG_all"], j["avant_TOI_sec_all"]),
        "j_passes60": par60(j["avant_passes_all"], j["avant_TOI_sec_all"]),
        "j_tirs60": par60(j["avant_tirs_all"], j["avant_TOI_sec_all"]),
        "j_points60": par60(j["avant_points_all"], j["avant_TOI_sec_all"]),
        "j_an_min": (j["avant_TOI_sec_5on4"] / n / 60).round(2),
        "j_an_points": (j["avant_points_5on4"] / n).round(4),
        "r_toi_min": (j["TOI_sec_all"] / 60).round(2),
        "r_an_min": (j["TOI_sec_5on4"] / 60).round(2),
        "r_tirs": j["tirs_all"], "r_buts": j["buts_all"], "r_passes": j["passes_all"],
        "r_points": j["points_all"],
        "r_an_points": j["points_5on4"],
        "r_an_point_oui": (j["points_5on4"] >= 1).astype(int),
    })

    # --- Adversaire (stats accordées) ---
    ce = ["minutes_all", "GA_all", "SA_all", "HDSA_all", "xGA_all",
          "minutes_5on4", "GA_5on4", "SA_5on4", "HDSA_5on4", "ppGoalsAgainst", "timesShorthanded"]
    e = e.copy()
    e["donnees_mp"] = e["minutes_all"].notna().astype(int)  # 0 pour le match incomplet CHI-WPG
    e = cumul_precedent(e, "team", ce + ["donnees_mp"])
    nmp = e["avant_donnees_mp"].where(e["avant_donnees_mp"] > 0)
    nb = e["avant_nb"].where(e["avant_nb"] > 0)
    A = pd.DataFrame({
        "periode": e["periode"], "gameId": e["gameId"], "opp": e["team"],
        "a_nb": e["avant_nb"],
        "a_ga60": (e["avant_GA_all"] / e["avant_minutes_all"].where(e["avant_minutes_all"] > 0) * 60).round(3),
        "a_sa60": (e["avant_SA_all"] / e["avant_minutes_all"].where(e["avant_minutes_all"] > 0) * 60).round(3),
        "a_hdsa60": (e["avant_HDSA_all"] / e["avant_minutes_all"].where(e["avant_minutes_all"] > 0) * 60).round(3),
        "a_xga60": (e["avant_xGA_all"] / e["avant_minutes_all"].where(e["avant_minutes_all"] > 0) * 60).round(3),
        "a_dn_min": (e["avant_minutes_5on4"] / nmp).round(2),
        "a_pk": (1 - e["avant_ppGoalsAgainst"] / e["avant_timesShorthanded"].where(e["avant_timesShorthanded"] > 0)).round(4),
    })
    # avantages numériques obtenus par l'équipe du joueur dans CE match (résultat, connu après le match)
    R = e[["periode", "gameId", "team", "timesOnPP"]].rename(columns={"timesOnPP": "r_equipe_nb_an"})

    out = J.merge(A, on=["periode", "gameId", "opp"], how="left")
    out = out.merge(R, on=["periode", "gameId", "team"], how="left")
    out["date"] = pd.to_datetime(out["date"]).dt.date
    return out.sort_values(["periode", "date", "gameId", "team", "name"]).reset_index(drop=True)


TS = "toutes situations"
AN = "avantage numérique"
DN = "désavantage numérique"

NOMS = {
    "periode": "Saison",
    "gameId": "ID match",
    "date": "Date",
    "playerId": "ID joueur",
    "name": "Joueur",
    "position": "Position",
    "team": "Équipe",
    "opp": "Adversaire",
    "home_or_away": "Domicile / Visiteur",
    # joueur avant le match
    "j_no": "No match du joueur (continu sur les 2 saisons)",
    "j_nb": "JOUEUR - Matchs joués avant ce match",
    "j_toi_min": "JOUEUR - Info - Temps de jeu moyen par match en min (toutes situations)",
    "j_ixg60": "JOUEUR - V1 Qualité de finition - Buts attendus ixG par 60 min (toutes situations)",
    "j_passes60": "JOUEUR - V2 Création de jeu - Passes par 60 min (toutes situations)",
    "j_tirs60": "JOUEUR - V3 Volume de tirs - Tirs au but par 60 min (toutes situations)",
    "j_points60": "JOUEUR - Info - Production offensive - Points par 60 min (toutes situations)",
    "j_an_min": "JOUEUR - V4 Utilisation en avantage numérique - Temps moyen en AN par match en min",
    "j_an_points": "JOUEUR - AN Production - Points en avantage numérique par match",
    # adversaire avant le match
    "a_nb": "ADVERSAIRE - Matchs joués avant ce match",
    "a_ga60": "ADVERSAIRE - V5 Perméabilité défensive - Buts accordés par 60 min (toutes situations)",
    "a_sa60": "ADVERSAIRE - V6 Volume de tirs accordés - Tirs au but accordés par 60 min (toutes situations)",
    "a_hdsa60": "ADVERSAIRE - V7 Chances de qualité accordées - Tirs de haute dangerosité accordés par 60 min (toutes situations)",
    "a_xga60": "ADVERSAIRE - Info - Buts attendus accordés xGA par 60 min (toutes situations)",
    "a_dn_min": "ADVERSAIRE - AN Indiscipline - Temps moyen en désavantage numérique par match en min",
    "a_pk": "ADVERSAIRE - V8 Efficacité en désavantage numérique - PK%",
    # résultats du match
    "r_tirs": "RÉSULTAT - Tirs au but (" + TS + ")",
    "r_buts": "RÉSULTAT - Buts (" + TS + ")",
    "r_passes": "RÉSULTAT - Passes (" + TS + ")",
    "r_points": "RÉSULTAT - Points (" + TS + ")",
    "r_an_points": "RÉSULTAT - Points en " + AN,
    "r_an_point_oui": "RÉSULTAT - Au moins 1 point en " + AN + " (1 = oui, 0 = non)",
}

NOTES = [
    ("Une ligne =", "Un joueur dans un match. Colonnes JOUEUR et ADVERSAIRE = moyennes AVANT ce match ; colonnes RÉSULTAT = ce qui s'est passé dans ce match."),
    ("Avant ce match", "Cumul de tous les matchs précédents, match de la ligne exclu (aucune fuite d'information)."),
    ("Continuité", "Les deux saisons forment une seule série : 82 matchs 2025-2026 puis 5 matchs 2026-2027 (match 83 à 87). "
                   "Le 1er match 2026-2027 utilise donc les moyennes des 82 matchs 2025-2026. Même chose pour l'adversaire."),
    ("Limite de la continuité", "Les moyennes de l'adversaire portent sur son ancienne formation (changements de joueurs et d'entraîneur pendant l'été). "
                                "Les recrues et les joueurs absents en 2025-2026 commencent à zéro en 2026-2027."),
    ("Premier match", "1er match du joueur (ou de l'adversaire) : colonnes JOUEUR (ou ADVERSAIRE) vides, aucun match avant. "
                      "Dès le 2e match, cumul des matchs précédents. Moyennes instables sur 1 à 9 matchs : filtre ≥ 10 pour la régression."),
    ("Saisons", "2025-2026 : saison régulière complète. 2026-2027 : 5 premiers matchs de chaque joueur / équipe."),
    ("Par 60 min (toutes situations)", "Total ÷ temps de jeu total × 60, sur les matchs précédents (somme des totaux, pas moyenne de moyennes)."),
    ("Avantage numérique", "Analyse ciblée : probabilité de faire au moins 1 point en AN selon le temps moyen du joueur en AN par match "
                           "et le temps moyen de l'adversaire en désavantage par match. Moyenne de « Au moins 1 point en AN » = probabilité."),
    ("Avantage numérique (joueur)", "Situation 5 contre 4 pour l'équipe du joueur."),
    ("Désavantage numérique (adversaire)", "Quand l'adversaire est à 4 contre 5 (c'est l'équipe du joueur qui est en avantage)."),
    ("Accordés", "Produits par les patineurs adverses (méthode miroir à partir des game logs MoneyPuck)."),
    ("PK%", "1 − buts accordés en désavantage ÷ nombre de désavantages (API NHL)."),
    ("V1 à V8", "Les 8 variables du modèle matchup. Joueur : V1 Qualité de finition (ixG/60), V2 Création de jeu (Passes/60), "
                "V3 Volume de tirs (Tirs/60), V4 Utilisation en AN (temps en AN par match). Adversaire : V5 Perméabilité défensive "
                "(Buts accordés/60), V6 Volume de tirs accordés (Tirs accordés/60), V7 Chances de qualité accordées (Tirs HD accordés/60), "
                "V8 Efficacité en désavantage numérique (PK%)."),
    ("Info", "Colonnes complémentaires, hors des 8 variables : utiles pour explorer, pas obligatoires dans la régression."),
    ("AN Indiscipline", "Temps moyen de l'adversaire en désavantage numérique : sert à l'analyse de la probabilité de point en AN (avec V4)."),
    ("Match incomplet connu", "2025020964 (CHI à WPG, 3 mars 2026) : patineurs de CHI absents de MoneyPuck : aucune ligne pour eux, et colonnes ADVERSAIRE vides pour les joueurs de WPG dans ce match. À exclure."),
    ("Sources", "Game logs patineurs MoneyPuck (miroir peter-tanner.com) ; avantages numériques : api-web.nhle.com."),
]


def main():
    joueurs, equipes = [], []
    for saison, libelle, n_max in PERIODES:
        print(f"\n========== {libelle} ==========")
        df = charger_skaters(saison)
        # avantages numériques de tous les matchs : l'adversaire peut en être à son 6e match ou plus
        pk = charger_pk(saison, sorted(df["gameId"].unique()))
        j = lignes_joueurs(df, n_max, libelle)   # joueurs : N premiers matchs (ou saison complète)
        e = lignes_equipes(df, pk, None, libelle)  # équipes : tous les matchs, pour les moyennes avant match
        print(f"  -> {len(j)} lignes joueur-match")
        joueurs.append(j)
        equipes.append(e)

    print("\nCalcul des moyennes avant chaque match (continuité entre les saisons)...")
    analyse = construire_analyse(pd.concat(joueurs, ignore_index=True), pd.concat(equipes, ignore_index=True))
    analyse["home_or_away"] = analyse["home_or_away"].map({"HOME": "Domicile", "AWAY": "Visiteur"}) \
        .fillna(analyse["home_or_away"])
    analyse = analyse[list(NOMS)].rename(columns=NOMS)

    print("\nÉcriture du fichier Excel (1 à 2 minutes)...")
    with pd.ExcelWriter(FICHIER_SORTIE, engine="openpyxl") as xl:
        analyse.to_excel(xl, sheet_name="Analyse", index=False)
        pd.DataFrame(NOTES, columns=["Sujet", "Explication"]).to_excel(xl, sheet_name="Notes", index=False)
        ws = xl.book["Analyse"]
        ws.freeze_panes = "F2"
        ws.auto_filter.ref = ws.dimensions
        couleurs = {"JOUEUR": "DDEBF7", "ADVERSAIRE": "FCE4D6", "RÉSULTAT": "E2EFDA"}
        for cell in ws[1]:
            cell.alignment = Alignment(wrap_text=True, vertical="top")
            groupe = str(cell.value).split(" - ")[0]
            if groupe in couleurs:
                cell.fill = PatternFill("solid", fgColor=couleurs[groupe])
            ws.column_dimensions[cell.column_letter].width = 18
        ws.column_dimensions["E"].width = 22
        ws.row_dimensions[1].height = 75
        notes = xl.book["Notes"]
        notes.column_dimensions["A"].width = 40
        notes.column_dimensions["B"].width = 130

    print(f"-> {FICHIER_SORTIE}")
    print("✅ TERMINÉ")


if __name__ == "__main__":
    main()
