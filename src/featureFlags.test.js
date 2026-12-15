import { render, screen, waitFor } from '@testing-library/react';
import { FEATURE_FLAGS, isFeatureEnabled, useFeature } from './featureFlags';

// ===================== isFeatureEnabled (14 decembre 2026) =====================

describe('isFeatureEnabled', () => {
  const ORIGINAL_ENV = process.env;
  beforeEach(() => { process.env = { ...ORIGINAL_ENV }; });
  afterAll(() => { process.env = ORIGINAL_ENV; });

  test('drapeaux par defaut : pool/poolTools/newsFeed sont tous desactives', () => {
    expect(FEATURE_FLAGS.pool).toBe(false);
    expect(FEATURE_FLAGS.poolTools).toBe(false);
    expect(FEATURE_FLAGS.newsFeed).toBe(false);
  });

  // guidedOnboarding est passe a `true` le 16 decembre 2026 (actif pour tout nouvel utilisateur,
  // voir src/App.js/src/GuidedOnboarding.js) -- cas different des autres drapeaux ci-dessus,
  // encore en admin-preview.
  test('drapeau guidedOnboarding : actif par defaut (deploye a tout le monde, plus seulement les admins)', () => {
    expect(FEATURE_FLAGS.guidedOnboarding).toBe(true);
    expect(isFeatureEnabled('guidedOnboarding')).toBe(true);
    expect(isFeatureEnabled('guidedOnboarding', { isAdmin: false })).toBe(true);
  });

  test('variable d\'environnement REACT_APP_FEATURE_GUIDED_ONBOARDING=false coupe le drapeau pour tout le monde, meme s\'il vaut true par defaut', () => {
    process.env.REACT_APP_FEATURE_GUIDED_ONBOARDING = 'false';
    expect(isFeatureEnabled('guidedOnboarding')).toBe(false);
    expect(isFeatureEnabled('guidedOnboarding', { isAdmin: false })).toBe(false);
    // Un admin continue de le voir malgre tout (apercu admin toujours prioritaire).
    expect(isFeatureEnabled('guidedOnboarding', { isAdmin: true })).toBe(true);
  });

  test('nom de variable d\'environnement multi-mots : camelCase converti en SNAKE_CASE (GUIDED_ONBOARDING, pas GUIDEDONBOARDING)', () => {
    process.env.REACT_APP_FEATURE_GUIDEDONBOARDING = 'false'; // mauvais nom (sans underscore) -- ignore
    expect(isFeatureEnabled('guidedOnboarding')).toBe(true); // retombe sur la valeur par defaut (true)
    process.env.REACT_APP_FEATURE_GUIDED_ONBOARDING = 'false'; // bon nom (SNAKE_CASE)
    expect(isFeatureEnabled('guidedOnboarding')).toBe(false);
  });

  test('un drapeau desactive reste desactive pour un non-admin', () => {
    expect(isFeatureEnabled('pool')).toBe(false);
    expect(isFeatureEnabled('pool', { isAdmin: false })).toBe(false);
  });

  test('un admin voit TOUJOURS la fonctionnalite, meme drapeau desactive', () => {
    expect(isFeatureEnabled('pool', { isAdmin: true })).toBe(true);
    expect(isFeatureEnabled('poolTools', { isAdmin: true })).toBe(true);
    expect(isFeatureEnabled('newsFeed', { isAdmin: true })).toBe(true);
  });

  test('variable d\'environnement REACT_APP_FEATURE_POOL=true active le drapeau pour tout le monde, sans etre admin', () => {
    process.env.REACT_APP_FEATURE_POOL = 'true';
    expect(isFeatureEnabled('pool')).toBe(true);
    expect(isFeatureEnabled('pool', { isAdmin: false })).toBe(true);
  });

  test('variable d\'environnement acceptant aussi "1" comme valeur vraie', () => {
    process.env.REACT_APP_FEATURE_POOL = '1';
    expect(isFeatureEnabled('pool')).toBe(true);
  });

  test('variable d\'environnement REACT_APP_FEATURE_POOL=false force le drapeau a faux (prioritaire sur FEATURE_FLAGS)', () => {
    process.env.REACT_APP_FEATURE_POOL = 'false';
    expect(isFeatureEnabled('pool')).toBe(false);
  });

  test('variable d\'environnement absente : retombe sur la valeur de FEATURE_FLAGS', () => {
    delete process.env.REACT_APP_FEATURE_POOL;
    expect(isFeatureEnabled('pool')).toBe(false);
  });

  test('isAdmin reste prioritaire meme si la variable d\'environnement force le drapeau a faux', () => {
    process.env.REACT_APP_FEATURE_POOL = 'false';
    expect(isFeatureEnabled('pool', { isAdmin: true })).toBe(true);
  });

  test('un nom de drapeau inconnu est traite comme desactive par defaut (jamais une exception)', () => {
    expect(isFeatureEnabled('unDrapeauQuiNexistePas')).toBe(false);
  });
});

// ===================== useFeature (hook autonome) =====================

jest.mock('./supabase', () => ({
  supabase: {
    auth: { getSession: jest.fn(), onAuthStateChange: jest.fn() },
    rpc: jest.fn(),
  },
}));
const { supabase } = require('./supabase');

function Harness({ nom }) {
  const actif = useFeature(nom);
  return <span data-testid="actif">{String(actif)}</span>;
}

describe('useFeature', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    supabase.auth.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: jest.fn() } } });
  });

  test('visiteur non connecte, drapeau desactive : false (jamais admin sans session)', async () => {
    supabase.auth.getSession.mockResolvedValue({ data: { session: null } });
    render(<Harness nom="pool" />);
    await waitFor(() => expect(screen.getByTestId('actif').textContent).toBe('false'));
    expect(supabase.rpc).not.toHaveBeenCalled();
  });

  test('utilisateur connecte et admin : true meme si le drapeau est desactive', async () => {
    supabase.auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'u1' } } } });
    supabase.rpc.mockResolvedValue({ data: true, error: null });
    render(<Harness nom="pool" />);
    await waitFor(() => expect(supabase.rpc).toHaveBeenCalledWith('is_admin'));
    await waitFor(() => expect(screen.getByTestId('actif').textContent).toBe('true'));
  });

  test('utilisateur connecte mais pas admin : false', async () => {
    supabase.auth.getSession.mockResolvedValue({ data: { session: { user: { id: 'u2' } } } });
    supabase.rpc.mockResolvedValue({ data: false, error: null });
    render(<Harness nom="pool" />);
    await waitFor(() => expect(supabase.rpc).toHaveBeenCalledWith('is_admin'));
    expect(screen.getByTestId('actif').textContent).toBe('false');
  });
});
