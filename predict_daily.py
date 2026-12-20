"""
predict_daily.py
----------------
Pipeline quotidien des probabilités joueur de Betrics (GitHub Actions, chaque matin).

1. Télécharge les game logs MoneyPuck À JOUR (2025-2026 + saison en cours, TOUS les matchs)
   et les avantages numériques de l'API NHL (cache data/model/team_pk_<saison>.csv).
2. Reconstruit la table d'analyse (une ligne par joueur et par match, moyennes AVANT le match,
   continuité entre les saisons) avec les fonctions de betrics_analyse.py.
3. Recalcule les coefficients des 5 modèles sur TOUS les matchs disputés à ce jour :
     - Tirs        : binomiale négative (lien log)
     - Buts, Passes, Points, Points en AN : Poisson (lien log)
   Garde-fou : si un coefficient bouge anormalement (fichier MoneyPuck incomplet, etc.),
   on garde les coefficients de la veille pour ce résultat.
4. Calcule les moyennes de chaque joueur et de chaque équipe jusqu'à hier,
   puis les probabilités pour chaque joueur des matchs du jour.
5. Écrit :
     public/data/model_coefficients.json
     public/data/predictions_latest.json
     public/data/predictions/predictions_YYYY-MM-DD.json   (historique, pour suivre la calibration)

Usage :
  python predict_daily.py                 # matchs d'aujourd'hui (heure de Toronto)
  python predict_daily.py --date 2026-12-05
"""

import argparse
import json
import math
import os
import sys
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import numpy as np
import pandas as pd
from scipy.optimize import minimize_scalar
from scipy.special import gammaln
from scipy.stats import nbinom, poisson

import betrics_analyse as ba

RACINE = os.path.dirname(os.path.abspath(__file__))
DOSSIER_CACHE = os.path.join(RACINE, "data", "model")          # team_pk_*.csv (commités) + skaters_*.csv (ignorés)
DOSSIER_PUBLIC = os.path.join(RACINE, "public", "data")
FICHIER_COEFS = os.path.join(DOSSIER_PUBLIC, "model_coefficients.json")
FICHIER_LATEST = os.path.join(DOSSIER_PUBLIC, "predictions_latest.json")
DOSSIER_HISTO = os.path.join(DOSSIER_PUBLIC, "predictions")

SAISON_DEBUT = 2025            # première saison de la série continue (2025-2026)
FUSEAU = ZoneInfo("America/Toronto")

# variable du modèle -> colonne de la table d'analyse
VARIABLES = {
    "toi": "j_toi_min",
    "ixg60": "j_ixg60",
    "a60": "j_passes60",
    "sog60": "j_tirs60",
    "pp_toi": "j_an_min",
    "pp_pts_pg": "j_an_points",
    "opp_sa60": "a_sa60",
    "is_d": "is_d",
    "opp_xga60": "a_xga60",
    "opp_pk_pct": "a_pk",
}
NOMS_VAR = ["const"] + list(VARIABLES)

# Variables candidates : ajoutées à un modèle SEULEMENT si elles prédisent mieux les matchs de la saison en cours
# (test automatique chaque jour : modèle calibré sur les saisons passées, évalué sur la saison en cours).
VARIABLES_PLUS = {
    "gax60": "j_gax60",          # buts au-dessus des attendus par 60 min (talent de finition)
    "buts_rec10": "buts_rec10",  # buts par match sur les 10 derniers matchs (forme récente)
    "gax_fiable": "gax_fiable",  # GAx/60 pondéré par l'historique : nb / (nb + K) -> plus de poids aux longs historiques
}
K_FIABILITE = 80          # matchs : à 80 matchs joués, on accorde 50 % de crédit au GAx/60 du joueur
CANDIDATS = {             # ensembles de variables testés chaque jour (le meilleur sur la saison en cours gagne)
    "base": [],
    "gax+forme": ["gax60", "buts_rec10"],
    "gax_fiable+forme": ["gax_fiable", "buts_rec10"],
}
TOUTES_VARIABLES = {**VARIABLES, **VARIABLES_PLUS}
MIN_LIGNES_TEST = 3000   # en dessous (début de saison), on garde le modèle de base

RESULTATS = {
    # résultat : (colonne réelle, loi, seuils affichés)
    "tirs": ("r_tirs", "binomiale_negative", [2, 3, 4]),
    "buts": ("r_buts", "poisson", [1]),
    "passes": ("r_passes", "poisson", [1]),
    "points": ("r_points", "poisson", [1, 2, 3]),
    "points_an": ("r_an_points", "poisson", [1]),
}

LIBELLE_MODELE = ("Probabilités calculées par régression de Poisson (binomiale négative pour les tirs) "
                  "sur tous les matchs depuis 2025-2026. Mises à jour après chaque match.")

GARDE_FOU_T = 5.0   # un coefficient qui bouge de plus de 5 erreurs-types en un jour = suspect


# ---------------------------------------------------------------------------
# 1-2. Données
# ---------------------------------------------------------------------------
def saison_en_cours(aujourd_hui):
    # la saison N-(N+1) commence en septembre/octobre de l'année N
    return aujourd_hui.year if aujourd_hui.month >= 8 else aujourd_hui.year - 1


def charger_donnees(saison_courante):
    """Retourne (j, e) : lignes joueur-match et équipe-match de toutes les saisons, sans limite de matchs."""
    os.makedirs(DOSSIER_CACHE, exist_ok=True)
    cwd = os.getcwd()
    os.chdir(DOSSIER_CACHE)   # betrics_analyse lit/écrit ses caches dans le dossier courant
    try:
        joueurs, equipes = [], []
        for saison in range(SAISON_DEBUT, saison_courante + 1):
            libelle = f"{saison}-{saison + 1}"
            print(f"\n========== {libelle} ==========")
            if saison == saison_courante and os.path.exists(f"skaters_{saison}.csv"):
                os.remove(f"skaters_{saison}.csv")   # saison en cours : toujours retélécharger
            df = ba.charger_skaters(saison)
            pk = ba.charger_pk(saison, sorted(df["gameId"].unique()))
            joueurs.append(ba.lignes_joueurs(df, None, libelle))
            equipes.append(ba.lignes_equipes(df, pk, None, libelle))
    finally:
        os.chdir(cwd)
    return pd.concat(joueurs, ignore_index=True), pd.concat(equipes, ignore_index=True)


def table_modele(analyse):
    """Lignes utilisables pour la régression : toutes les variables et tous les résultats connus."""
    t = analyse.copy()
    t["is_d"] = (t["position"] == "D").astype(float)
    # forme récente : moyenne de buts des 10 matchs PRÉCÉDENTS (match de la ligne exclu), continuité entre saisons
    t = t.sort_values(["playerId", "date", "gameId"])
    t["buts_rec10"] = t.groupby("playerId")["r_buts"].transform(lambda s: s.shift(1).rolling(10, min_periods=1).mean())
    t["gax_fiable"] = t["j_gax60"] * t["j_nb"] / (t["j_nb"] + K_FIABILITE)
    cols = list(TOUTES_VARIABLES.values()) + [c for c, _, _ in RESULTATS.values()]
    t = t.dropna(subset=cols)
    return t


# ---------------------------------------------------------------------------
# 3. Régressions (lien log)
# ---------------------------------------------------------------------------
def matrice(t, noms=None):
    noms = noms or list(VARIABLES)
    return np.column_stack([np.ones(len(t))] + [t[TOUTES_VARIABLES[n]].to_numpy(float) for n in noms])


def log_vraisemblance(X, y, b, loi, r=None):
    mu = np.exp(X @ b)
    if loi == "binomiale_negative":
        return float((gammaln(y + r) - gammaln(r) - gammaln(y + 1) + r * np.log(r / (r + mu)) + y * np.log(mu / (r + mu))).sum())
    return float((y * np.log(mu) - mu - gammaln(y + 1)).sum())


def ajuster(X, y, loi):
    if loi == "binomiale_negative":
        return ajuster_binomiale_negative(X, y)
    b, se = ajuster_poisson(X, y)
    return b, se, None


def irls(X, y, poids_mu, b0=None, iters=100):
    """Newton / IRLS pour un modèle à lien log. poids_mu(mu) = poids de Fisher."""
    b = np.zeros(X.shape[1]) if b0 is None else b0.copy()
    if b0 is None:
        b[0] = math.log(max(y.mean(), 1e-6))
    for _ in range(iters):
        mu = np.exp(X @ b)
        w = poids_mu(mu)
        H = (X * w[:, None]).T @ X
        g = (X * w[:, None]).T @ ((y - mu) / mu)
        pas = np.linalg.solve(H, g)
        b += pas
        if np.abs(pas).max() < 1e-10:
            break
    mu = np.exp(X @ b)
    H = (X * poids_mu(mu)[:, None]).T @ X
    se = np.sqrt(np.diag(np.linalg.inv(H)))
    return b, se


def ajuster_poisson(X, y):
    return irls(X, y, lambda mu: mu)


def ajuster_binomiale_negative(X, y):
    b, _ = ajuster_poisson(X, y)
    r = 10.0
    for _ in range(30):
        mu = np.exp(X @ b)

        def nll(log_r):
            rr = math.exp(log_r)
            return -(gammaln(y + rr) - gammaln(rr) + rr * np.log(rr / (rr + mu)) + y * np.log(mu / (rr + mu))).sum()

        r_nouveau = math.exp(minimize_scalar(nll, bounds=(-3, 8), method="bounded").x)
        b, se = irls(X, y, lambda m, rr=r_nouveau: m / (1 + m / rr), b0=b)
        if abs(r_nouveau - r) < 1e-4:
            r = r_nouveau
            break
        r = r_nouveau
    return b, se, r


def choisir_variables(t, col, loi, saison_test):
    """Compare les ensembles de variables CANDIDATS sur la saison en cours (jamais vue à l'entraînement)."""
    base = list(VARIABLES)
    test = (t["periode"] == saison_test).to_numpy()
    if test.sum() < MIN_LIGNES_TEST or (~test).sum() < MIN_LIGNES_TEST:
        return base, {"choix": "base", "raison": f"pas assez de lignes pour tester ({int(test.sum())})"}
    y = t[col].to_numpy(float)
    scores = {}
    for lab, extra in CANDIDATS.items():
        X = matrice(t, base + extra)
        b, _, r = ajuster(X[~test], y[~test], loi)
        scores[lab] = round(log_vraisemblance(X[test], y[test], b, loi, r), 2)
    choix = max(scores, key=scores.get)
    return base + CANDIDATS[choix], {"choix": choix, "lignes_test": int(test.sum()), "logvrais": scores}


def calibrer(t, saison_test):
    modeles = {}
    for nom, (col, loi, _) in RESULTATS.items():
        noms, test = choisir_variables(t, col, loi, saison_test)
        X = matrice(t, noms)
        y = t[col].to_numpy(float)
        b, se, r = ajuster(X, y, loi)
        tous = ["const"] + noms
        m = {"loi": loi, "variables": noms, "test": test,
             "coef": {n: round(float(v), 6) for n, v in zip(tous, b)},
             "se": {n: round(float(v), 6) for n, v in zip(tous, se)}}
        if r is not None:
            m["r"] = round(float(r), 4)
        modeles[nom] = m
        gain = (f" | test saison en cours : {test['logvrais']} -> {test['choix']}"
                if "logvrais" in test else f" | {test['raison']}")
        print(f"  {nom:10s} " + " ".join(f"{n}={v:+.4f}" for n, v in m["coef"].items()) + (f" r={r:.2f}" if r else "") + gain)
    return modeles


def appliquer_garde_fou(nouveaux, n_lignes):
    """Garde les coefficients de la veille pour un résultat dont un coefficient bouge anormalement."""
    if not os.path.exists(FICHIER_COEFS):
        return nouveaux, []
    with open(FICHIER_COEFS, encoding="utf-8") as f:
        ancien = json.load(f)
    alertes = []
    if n_lignes < ancien.get("n_lignes", 0):
        alertes.append(f"moins de lignes qu'hier ({n_lignes} < {ancien['n_lignes']}) : coefficients d'hier conservés")
        return ancien["resultats"], alertes
    gardes = {}
    for nom, m in nouveaux.items():
        vieux = ancien.get("resultats", {}).get(nom)
        if vieux and vieux.get("variables", list(VARIABLES)) != m["variables"]:
            alertes.append(f"{nom} : nouvel ensemble de variables ({m['test']['choix']}), garde-fou non appliqué aujourd'hui")
            gardes[nom] = m
            continue
        suspect = vieux and any(abs(m["coef"][v] - vieux["coef"][v]) > GARDE_FOU_T * m["se"][v] for v in m["coef"])
        if suspect:
            alertes.append(f"{nom} : changement anormal des coefficients, ceux d'hier sont conservés")
            gardes[nom] = vieux
        else:
            gardes[nom] = m
    return gardes, alertes


# ---------------------------------------------------------------------------
# 4. État des joueurs et des équipes jusqu'à hier
# ---------------------------------------------------------------------------
def etat_joueurs(j):
    j = j.sort_values(["playerId", "date", "gameId"])
    s = j.groupby("playerId").agg(
        nb=("gameId", "count"),
        toi_all=("TOI_sec_all", "sum"), ixg_all=("ixG_all", "sum"), buts_all=("buts_all", "sum"),
        buts_rec10=("buts_all", lambda s: s.tail(10).mean()),
        passes_all=("passes_all", "sum"), tirs_all=("tirs_all", "sum"),
        toi_an=("TOI_sec_5on4", "sum"), points_an=("points_5on4", "sum"),
        name=("name", "last"), position=("position", "last"), team=("team", "last"),
        dernier_match=("date", "last"),
    )
    toi = s["toi_all"].where(s["toi_all"] > 0)
    return pd.DataFrame({
        "name": s["name"], "position": s["position"], "team_dernier_match": s["team"],
        "dernier_match": s["dernier_match"], "nb": s["nb"],
        "toi": s["toi_all"] / s["nb"] / 60,
        "ixg60": s["ixg_all"] / toi * 3600,
        "a60": s["passes_all"] / toi * 3600,
        "sog60": s["tirs_all"] / toi * 3600,
        "pp_toi": s["toi_an"] / s["nb"] / 60,
        "pp_pts_pg": s["points_an"] / s["nb"],
        "is_d": (s["position"] == "D").astype(float),
        "gax60": (s["buts_all"] - s["ixg_all"]) / toi * 3600,
        "buts_rec10": s["buts_rec10"],
        "gax_fiable": (s["buts_all"] - s["ixg_all"]) / toi * 3600 * s["nb"] / (s["nb"] + K_FIABILITE),
    })


def etat_equipes(e):
    ok = e["minutes_all"].notna()
    s = e[ok].groupby("team")[["minutes_all", "SA_all", "xGA_all"]].sum()
    pk = e.groupby("team")[["ppGoalsAgainst", "timesShorthanded"]].sum()
    out = pd.DataFrame({
        "opp_sa60": s["SA_all"] / s["minutes_all"] * 60,
        "opp_xga60": s["xGA_all"] / s["minutes_all"] * 60,
    })
    out["opp_pk_pct"] = 1 - pk["ppGoalsAgainst"] / pk["timesShorthanded"].where(pk["timesShorthanded"] > 0)
    return out


# ---------------------------------------------------------------------------
# 5. Matchs du jour, alignements, probabilités
# ---------------------------------------------------------------------------
def matchs_du_jour(date_str):
    data = ba.get_json(f"https://api-web.nhle.com/v1/schedule/{date_str}") or {}
    matchs = []
    for jour in data.get("gameWeek", []):
        if jour.get("date") != date_str:
            continue
        for g in jour.get("games", []):
            if g.get("gameType") != 2:
                continue
            matchs.append({"gameId": str(g["id"]), "startTimeUTC": g.get("startTimeUTC"),
                           "home": g["homeTeam"]["abbrev"], "away": g["awayTeam"]["abbrev"]})
    return matchs


def joueurs_equipe(team, joueurs, date_ref):
    """Patineurs de l'équipe : roster officiel NHL, sinon joueurs dont le dernier match était avec elle."""
    roster = ba.get_json(f"https://api-web.nhle.com/v1/roster/{team}/current")
    if roster:
        ids = [p["id"] for grp in ("forwards", "defensemen") for p in roster.get(grp, [])]
        return [i for i in ids if i in joueurs.index]
    recents = joueurs[(joueurs["team_dernier_match"] == team) &
                      (pd.to_datetime(joueurs["dernier_match"]) >= pd.Timestamp(date_ref) - pd.Timedelta(days=30))]
    return list(recents.index)


def probabilites(modeles, x):
    attendus, probs = {}, {}
    for nom, (_, loi, seuils) in RESULTATS.items():
        m = modeles[nom]
        noms = m.get("variables", list(VARIABLES))
        lam = float(math.exp(m["coef"]["const"] + sum(m["coef"][v] * x[v] for v in noms)))
        attendus[nom] = round(lam, 3)
        if loi == "binomiale_negative":
            r = m["r"]
            probs[nom] = {str(k): round(float(nbinom.sf(k - 1, r, r / (r + lam))), 4) for k in seuils}
        else:
            probs[nom] = {str(k): round(float(poisson.sf(k - 1, lam)), 4) for k in seuils}
    return attendus, probs


VARS_ADVERSAIRE = ("opp_sa60", "opp_xga60", "opp_pk_pct")
STATS_MATCHUP = ("tirs", "buts", "passes", "points")           # affichées par match dans la carte
COMPOSANTES_MATCHUP = ("tirs", "points")                       # composantes indépendantes du score (volume, production)
STATS_H2H = {"tirs": "tirs_all", "buts": "buts_all", "passes": "passes_all", "points": "points_all"}
K_MIN, K_MAX = 5.0, 500.0      # bornes de la crédibilité estimée (en événements attendus)
ECHELLE_MIN = 0.03             # écart minimal (3 %) pour aller de 50 à 0 ou 100


def tables_h2h(j):
    """Cumuls de chaque joueur par adversaire et au total (toutes les saisons depuis SAISON_DEBUT)."""
    cols = ["TOI_sec_all"] + list(STATS_H2H.values())
    d = j.dropna(subset=["TOI_sec_all"])
    d = d[d["TOI_sec_all"] > 0]
    par_adv = d.groupby(["playerId", "opp"])[cols].sum()
    par_adv["nb"] = d.groupby(["playerId", "opp"]).size()
    total = d.groupby("playerId")[cols].sum()
    total["nb"] = d.groupby("playerId").size()
    return par_adv, total


def paires_h2h(h2h):
    """Une ligne par (joueur, adversaire) : produit réel (O_) et attendu à son rythme contre les autres équipes (E_)."""
    par_adv, total = h2h
    p = par_adv.reset_index().merge(total.reset_index(), on="playerId", suffixes=("", "_tot"))
    toi_autres = p["TOI_sec_all_tot"] - p["TOI_sec_all"]
    p = p[toi_autres > 0].copy()
    toi_autres = toi_autres[toi_autres > 0]
    for nom, col in STATS_H2H.items():
        p[f"O_{nom}"] = p[col]
        p[f"E_{nom}"] = (p[f"{col}_tot"] - p[col]) / toi_autres * p["TOI_sec_all"]
    return p


def priors_defense(modeles, equipes, neutre):
    """Effet défensif de chaque équipe (modèle de régression) : production attendue ÷ contre un adversaire moyen."""
    eq = equipes[list(VARS_ADVERSAIRE)].astype(float)      # opp_pk_pct peut arriver en dtype object
    ne = neutre[list(VARS_ADVERSAIRE)].astype(float)
    out = {}
    for nom in COMPOSANTES_MATCHUP:
        c = modeles[nom]["coef"]
        out[nom] = np.exp(sum(c[v] * (eq[v] - ne[v]) for v in VARS_ADVERSAIRE if v in c))
    return pd.DataFrame(out, index=eq.index)


def estimer_K(p, modeles):
    """Empirique bayésien (méthode des moments) : quelle part des écarts face à face est RÉELLE et non du hasard ?
    var(O-E) = bruit (Poisson / binomiale négative) + tau² × E²  ->  tau² = Σ[(O-E)² - bruit] / ΣE²  ->  K = 1 / tau².
    Grand K = l'historique face à face prédit peu (surtout du hasard) ; petit K = il compte vraiment."""
    K = {}
    for nom in COMPOSANTES_MATCHUP:
        m = p[f"E_{nom}"] > 0
        O, E, nb = p.loc[m, f"O_{nom}"], p.loc[m, f"E_{nom}"], p.loc[m, "nb"]
        r = modeles[nom].get("r")
        bruit = E * (1 + (E / nb) / r) if r else E
        tau2 = float(((O - E) ** 2 - bruit).sum() / (E ** 2).sum())
        K[nom] = K_MAX if tau2 <= 1 / K_MAX else float(np.clip(1 / tau2, K_MIN, K_MAX))
    return K


def echelle_matchup(p, priors, K):
    """Écart d'effet qui correspond à un score de 0 ou 100 : 2 écarts-types des effets de toutes les paires
    joueur-adversaire observées -> les scores se répartissent réellement entre 0 et 100 (≈ 95 % entre les deux)."""
    p = p[p["opp"].isin(priors.index)]
    effets = []
    for nom in COMPOSANTES_MATCHUP:
        pr = priors[nom].reindex(p["opp"]).to_numpy()
        effets.append((p[f"O_{nom}"].to_numpy() + K[nom] * pr) / (p[f"E_{nom}"].to_numpy() + K[nom]))
    e = np.mean(effets, axis=0) - 1
    return max(ECHELLE_MIN, 2 * float(np.std(e)))


def parametres_matchup(modeles, equipes, neutre, h2h):
    p = paires_h2h(h2h)
    priors = priors_defense(modeles, equipes, neutre)
    K = estimer_K(p, modeles)
    echelle = echelle_matchup(p, priors, K)
    print("  Matchup : K " + " ".join(f"{n}={v:.1f}" for n, v in K.items()) + f" | échelle ±{echelle * 100:.1f} %")
    return {"K": K, "echelle": echelle}


def qualite_matchup(modeles, adv, neutre, pid, opp, h2h, params):
    """Analyse INDIVIDUELLE : production du joueur contre CET adversaire ÷ sa production contre les autres équipes,
    rétrécie vers l'effet défensif de l'adversaire (prior) :  ratio = (réel + K × prior) / (attendu + K).
    K est estimé chaque jour sur toutes les paires joueur-adversaire (estimer_K) : peu de matchs -> proche de
    l'effet défensif ; beaucoup de matchs ET un écart répété -> l'historique du joueur compte.
    Deux composantes indépendantes : tirs (volume) et points (production ; buts et passes y sont déjà inclus).
    N'affecte pas les probabilités (déjà calculées contre l'adversaire réel)."""
    par_adv, total = h2h
    K, echelle = params["K"], params["echelle"]
    vs = par_adv.loc[(pid, opp)] if (pid, opp) in par_adv.index else None
    tot = total.loc[pid] if pid in total.index else None
    nb_vs = int(vs["nb"]) if vs is not None else 0
    nb_autres = int(tot["nb"]) - nb_vs if tot is not None else 0
    toi_autres = float(tot["TOI_sec_all"] - vs["TOI_sec_all"]) if (vs is not None and tot is not None) else 0.0

    par_match = {}
    for nom in STATS_MATCHUP:
        col = STATS_H2H[nom]
        par_match[nom] = {
            "vs": round(float(vs[col]) / nb_vs, 3) if nb_vs else None,
            "autres": round(float(tot[col] - (vs[col] if vs is not None else 0)) / nb_autres, 3) if nb_autres else None,
        }

    effets, effets_def, poids = {}, {}, {}
    for nom in COMPOSANTES_MATCHUP:
        c = modeles[nom]["coef"]
        prior = math.exp(sum(c[v] * (adv[v] - neutre[v]) for v in VARS_ADVERSAIRE if v in c))
        col = STATS_H2H[nom]
        obs = attendu = 0.0
        if toi_autres > 0:
            obs = float(vs[col])
            attendu = float((tot[col] - vs[col]) / toi_autres * vs["TOI_sec_all"])
        effets[nom] = (obs + K[nom] * prior) / (attendu + K[nom])
        effets_def[nom] = prior
        poids[nom] = attendu / (attendu + K[nom])

    effet = sum(effets.values()) / len(effets)
    effet_def = sum(effets_def.values()) / len(effets_def)
    score = max(0.0, min(100.0, 50 + (effet - 1) / echelle * 50))
    return {
        "score": int(round(score)), "effet": round(effet - 1, 4),
        "effet_defense": round(effet_def - 1, 4),
        "effet_historique": round(effet - effet_def, 4),
        "effets": {k: round(v - 1, 4) for k, v in effets.items()},
        "effets_defense": {k: round(v - 1, 4) for k, v in effets_def.items()},
        "historique": {
            "matchs_vs": nb_vs, "matchs_autres": nb_autres,
            "toi_vs_min": round(float(vs["TOI_sec_all"]) / 60, 1) if vs is not None else 0.0,
            "par_match": par_match,
            "poids": round(sum(poids.values()) / len(poids), 3),
        },
        "parametres": {"K": {k: round(v, 1) for k, v in K.items()}, "echelle": round(echelle, 4)},
        "adversaire": {v: round(float(adv[v]), 3) for v in VARS_ADVERSAIRE},
        "ligue": {v: round(float(neutre[v]), 3) for v in VARS_ADVERSAIRE},
    }


def predire(matchs, joueurs, equipes, modeles, date_str, h2h):
    sortie = []
    neutre = equipes[list(VARS_ADVERSAIRE)].mean()   # adversaire moyen de la ligue
    params = parametres_matchup(modeles, equipes.dropna(subset=list(VARS_ADVERSAIRE)), neutre, h2h)
    for g in matchs:
        for team, opp, lieu in ((g["home"], g["away"], "Domicile"), (g["away"], g["home"], "Visiteur")):
            if opp not in equipes.index or equipes.loc[opp].isna().any():
                print(f"  ATTENTION : pas de moyennes pour l'adversaire {opp}, {team} ignorée")
                continue
            adv = equipes.loc[opp]
            for pid in joueurs_equipe(team, joueurs, date_str):
                p = joueurs.loc[pid]
                x = {v: (adv[v] if v.startswith("opp_") else p[v]) for v in TOUTES_VARIABLES}
                if any(pd.isna(val) for val in x.values()):
                    continue
                matchup = qualite_matchup(modeles, adv, neutre, pid, opp, h2h, params)
                attendus, probs = probabilites(modeles, x)
                sortie.append({
                    "playerId": int(pid), "name": p["name"], "position": p["position"],
                    "team": team, "opp": opp, "lieu": lieu, "gameId": g["gameId"],
                    "matchs_joues": int(p["nb"]),
                    "variables": {k: round(float(v), 4) for k, v in x.items()},
                    "attendus": attendus, "probabilites": probs,
                    "matchup": matchup,
                })
    return sortie


# ---------------------------------------------------------------------------
def ecrire_json(chemin, contenu):
    os.makedirs(os.path.dirname(chemin), exist_ok=True)
    with open(chemin, "w", encoding="utf-8") as f:
        json.dump(contenu, f, ensure_ascii=False, indent=1)
    print(f"  -> {os.path.relpath(chemin, RACINE)}")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--date", help="date des matchs à prédire (AAAA-MM-JJ), défaut : aujourd'hui à Toronto")
    args = parser.parse_args()
    date_str = args.date or datetime.now(FUSEAU).date().isoformat()
    aujourd_hui = datetime.fromisoformat(date_str).date()
    saison = saison_en_cours(aujourd_hui)

    j, e = charger_donnees(saison)
    # on ne garde que les matchs AVANT la date à prédire (utile avec --date dans le passé)
    j = j[pd.to_datetime(j["date"]).dt.date < aujourd_hui]
    e = e[pd.to_datetime(e["date"]).dt.date < aujourd_hui]

    print("\nTable d'analyse (moyennes avant chaque match, continuité entre les saisons)...")
    t = table_modele(ba.construire_analyse(j, e))
    print(f"  {len(t)} lignes joueur-match utilisables jusqu'au {pd.to_datetime(j['date']).max().date()}")

    print("\nCalibration des 5 modèles sur tous les matchs disputés à ce jour...")
    modeles, alertes = appliquer_garde_fou(calibrer(t, f"{saison}-{saison + 1}"), len(t))
    for a in alertes:
        print(f"  ATTENTION : {a}")
    genere = datetime.now(timezone.utc).isoformat(timespec="seconds")
    ecrire_json(FICHIER_COEFS, {
        "version": date_str, "genere_le": genere, "n_lignes": int(len(t)),
        "donnees_jusqu_au": str(pd.to_datetime(j["date"]).max().date()),
        "modele": LIBELLE_MODELE, "variables": TOUTES_VARIABLES, "alertes": alertes, "resultats": modeles,
    })

    # Matchs du jour ET du lendemain : les probabilités sont visibles dès la veille (au matin), puis
    # recalculées le matin même avec les matchs de la veille inclus. Mêmes modèles pour les deux dates.
    joueurs, equipes = etat_joueurs(j), etat_equipes(e)
    h2h = tables_h2h(j)
    demain_str = (aujourd_hui + timedelta(days=1)).isoformat()
    par_date = {}
    for d in (date_str, demain_str):
        print(f"\nMatchs du {d}...")
        m = matchs_du_jour(d)
        print(f"  {len(m)} matchs")
        p = predire(m, joueurs, equipes, modeles, d, h2h)
        for x in m:
            x["date"] = d
        for x in p:
            x["date"] = d
        print(f"  {len(p)} joueurs projetés")
        par_date[d] = (m, p)

    lois = {nom: {"loi": m["loi"], **({"r": m["r"]} if "r" in m else {})} for nom, m in modeles.items()}
    infos_modele = {"libelle": LIBELLE_MODELE, "version": date_str, "n_lignes": int(len(t)),
                    "donnees_jusqu_au": str(pd.to_datetime(j["date"]).max().date()), "lois": lois}

    contenu = {
        "date": date_str, "dates": [date_str, demain_str], "genere_le": genere, "modele": infos_modele,
        "matchs": par_date[date_str][0] + par_date[demain_str][0],
        "joueurs": par_date[date_str][1] + par_date[demain_str][1],
    }
    ecrire_json(FICHIER_LATEST, contenu)
    # Historique : un fichier par date de match. Celui du lendemain est une projection de la veille,
    # remplacée demain matin par la version du jour même (c'est elle qui sert aux backtests).
    for d, (m, p) in par_date.items():
        ecrire_json(os.path.join(DOSSIER_HISTO, f"predictions_{d}.json"),
                    {"date": d, "genere_le": genere, "modele": infos_modele, "matchs": m, "joueurs": p,
                     "projection_veille": d != date_str})
    print("✅ TERMINÉ")


if __name__ == "__main__":
    sys.exit(main())