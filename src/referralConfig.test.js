import {
  bonusMonthsForVerifiedCount, nextReferralTier, captureReferralCodeFromUrl,
  readStoredReferralCode, saveReferralCode, clearStoredReferralCode, REFERRAL_LOCAL_KEY,
} from './referralConfig';

beforeEach(() => { window.localStorage.clear(); });

test('bonusMonthsForVerifiedCount : 0 avant le premier palier, palier le plus haut atteint (pas cumulatif)', () => {
  expect(bonusMonthsForVerifiedCount(0)).toBe(0);
  expect(bonusMonthsForVerifiedCount(2)).toBe(0);
  expect(bonusMonthsForVerifiedCount(3)).toBe(1);
  expect(bonusMonthsForVerifiedCount(4)).toBe(1);
  expect(bonusMonthsForVerifiedCount(5)).toBe(3);
  expect(bonusMonthsForVerifiedCount(10)).toBe(3);
});

test('nextReferralTier : prochain palier non atteint, null une fois tous les paliers depasses', () => {
  expect(nextReferralTier(0)).toEqual({ friends: 3, bonusMonths: 1 });
  expect(nextReferralTier(3)).toEqual({ friends: 5, bonusMonths: 3 });
  expect(nextReferralTier(5)).toBeNull();
  expect(nextReferralTier(99)).toBeNull();
});

test('captureReferralCodeFromUrl : memorise ?ref=CODE (normalise en majuscules)', () => {
  captureReferralCodeFromUrl('?ref=abc123');
  expect(readStoredReferralCode()).toBe('ABC123');
});

test('captureReferralCodeFromUrl : sans ?ref=, ne touche a rien', () => {
  captureReferralCodeFromUrl('?autre=1');
  expect(readStoredReferralCode()).toBeNull();
});

test('captureReferralCodeFromUrl : n\'ecrase jamais un code deja memorise (visite ulterieure sans ?ref=)', () => {
  saveReferralCode('PREMIER1');
  captureReferralCodeFromUrl('?ref=SECOND2');
  expect(readStoredReferralCode()).toBe('PREMIER1');
});

test('clearStoredReferralCode : efface bien la cle localStorage', () => {
  saveReferralCode('XYZ789AB');
  clearStoredReferralCode();
  expect(window.localStorage.getItem(REFERRAL_LOCAL_KEY)).toBeNull();
});
