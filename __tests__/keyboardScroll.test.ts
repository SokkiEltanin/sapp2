import { overlapAboveKeyboard, KB_GAP } from '../src/utils/keyboardOverlap';

describe('przewijanie nad klawiaturę', () => {
  it('pole nad klawiaturą — bez przewijania', () => {
    expect(overlapAboveKeyboard(200, 44, 800, 300)).toBe(0);
  });
  it('pole pod klawiaturą — przewija tak, by było KB_GAP nad nią', () => {
    // dół pola 700+44=744, klawiatura zaczyna się na 500 → 244 + odstęp
    expect(overlapAboveKeyboard(700, 44, 800, 300)).toBe(244 + KB_GAP);
  });
});
