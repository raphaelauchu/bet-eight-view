// jest-dom adds custom jest matchers for asserting on DOM nodes.
// allows you to do things like:
// expect(element).toHaveTextContent(/react/i)
// learn more: https://github.com/testing-library/jest-dom
import '@testing-library/jest-dom';

// Mode liste d'attente (src/securityConfig.js:isWaitlistModeEnabled, 19 decembre 2026) : actif par
// defaut en production, mais la quasi-totalite des tests existants simulent un utilisateur deja
// connecte et s'attendent a voir le dashboard normal -- jamais ecrit pour connaitre ce drapeau.
// Desactive ici par defaut pour TOUTE la suite ; les tests qui exercent specifiquement la liste
// d'attente (src/AppWaitlist.test.js) le reactivent eux-memes via
// `process.env.REACT_APP_WAITLIST_MODE = 'true'` dans leur propre beforeEach -- relu a chaque
// appel (pas une constante precalculee), donc sans effet de bord entre fichiers de test.
process.env.REACT_APP_WAITLIST_MODE = 'false';
