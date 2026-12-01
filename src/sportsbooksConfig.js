// Liste des sportsbooks reconnus par Betrics -- utilisee par la liste d'attente "Ajouter un
// sportsbook" (src/SportsbookWaitlist.js, aucune connexion reelle, juste une inscription
// d'interet) et par le mapping bookmaker <-> kind de compte bankroll (src/bankrollCalc.js).
// Le comparateur de cotes LNH qui utilisait aussi ce fichier (statuts reglementaires par
// province, mapping vers The Odds API) a ete retire du produit -- voir l'historique git si ces
// informations doivent etre reintroduites un jour.
export const SPORTSBOOKS = [
  { id: 'bet365', nom: 'bet365' },
  { id: 'betway', nom: 'Betway' },
  { id: 'bet99', nom: 'BET99' },
  { id: 'sportsinteraction', nom: 'Sports Interaction' },
];
