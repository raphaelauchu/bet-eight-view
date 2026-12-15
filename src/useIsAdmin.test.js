import { render, screen, waitFor, act } from '@testing-library/react';
import { useIsAdmin } from './App';

// ===================== useIsAdmin (14 decembre 2026) =====================
// Hook isole (pas App() en entier) : appelle is_admin() une seule fois apres connexion, false
// par defaut tant que la reponse n'est pas revenue, false sur erreur -- jamais de drapeau cote
// client, voir supabase/migrations/20261214_admin.sql.
jest.mock('./supabase', () => ({
  supabase: { rpc: jest.fn() },
}));
const { supabase } = require('./supabase');

function Harness({ utilisateur }) {
  const isAdmin = useIsAdmin(utilisateur);
  return <span data-testid="isAdmin">{String(isAdmin)}</span>;
}

beforeEach(() => {
  jest.clearAllMocks();
});

test('false par defaut avant que la reponse du RPC is_admin() ne revienne (reponse tardive)', async () => {
  let resoudre;
  supabase.rpc.mockReturnValue(new Promise((r) => { resoudre = r; }));

  render(<Harness utilisateur={{ id: 'u1' }} />);
  expect(screen.getByTestId('isAdmin').textContent).toBe('false');

  await act(async () => { resoudre({ data: true, error: null }); });
  await waitFor(() => expect(screen.getByTestId('isAdmin').textContent).toBe('true'));
});

test('reste false si is_admin() renvoie false', async () => {
  supabase.rpc.mockResolvedValue({ data: false, error: null });
  render(<Harness utilisateur={{ id: 'u2' }} />);
  await waitFor(() => expect(supabase.rpc).toHaveBeenCalledWith('is_admin'));
  expect(screen.getByTestId('isAdmin').textContent).toBe('false');
});

test('une erreur reseau/RPC (ex. forbidden, timeout) retombe sur false, jamais sur true', async () => {
  supabase.rpc.mockRejectedValue(new Error('network error'));
  render(<Harness utilisateur={{ id: 'u3' }} />);
  await waitFor(() => expect(supabase.rpc).toHaveBeenCalledWith('is_admin'));
  expect(screen.getByTestId('isAdmin').textContent).toBe('false');
});

// `data` n'est JAMAIS juste compare en `!!data` -- un mock de test generique (voir les tests
// d'integration de App()) qui resout `supabase.rpc(...)` en `{ data: [], error: null }` par
// defaut pour d'autres RPC (get_my_sessions/get_my_rank) ne doit jamais etre pris a tort pour un
// admin : `![] vaut true en JS, mais `data === true` doit rester strictement false ici.
test('data = [] (mock generique d\'un autre RPC) n\'est jamais interprete comme admin', async () => {
  supabase.rpc.mockResolvedValue({ data: [], error: null });
  render(<Harness utilisateur={{ id: 'u4' }} />);
  await waitFor(() => expect(supabase.rpc).toHaveBeenCalledWith('is_admin'));
  expect(screen.getByTestId('isAdmin').textContent).toBe('false');
});

test('aucun utilisateur connecte : jamais d\'appel RPC, isAdmin reste false', () => {
  render(<Harness utilisateur={null} />);
  expect(supabase.rpc).not.toHaveBeenCalled();
  expect(screen.getByTestId('isAdmin').textContent).toBe('false');
});

test('deconnexion : repasse a false et n\'applique plus une reponse tardive du compte precedent', async () => {
  let resoudre;
  supabase.rpc.mockReturnValue(new Promise((r) => { resoudre = r; }));
  const { rerender } = render(<Harness utilisateur={{ id: 'u5' }} />);

  rerender(<Harness utilisateur={null} />);
  expect(screen.getByTestId('isAdmin').textContent).toBe('false');

  await act(async () => { resoudre({ data: true, error: null }); });
  // La reponse tardive du compte precedent (deja deconnecte) ne doit jamais s'appliquer.
  expect(screen.getByTestId('isAdmin').textContent).toBe('false');
});
