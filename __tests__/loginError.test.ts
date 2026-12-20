import { loginErrorText } from '@/utils/loginError';

describe('loginErrorText', () => {
  it('anulowanie = cisza (Android i web)', () => {
    expect(loginErrorText(new Error('cancelled'))).toBeNull();
    expect(loginErrorText({ code: 'auth/popup-closed-by-user', message: 'Firebase: Error (auth/popup-closed-by-user).' })).toBeNull();
    expect(loginErrorText({ code: '12501', message: 'Sign in action cancelled' })).toBeNull();
  });
  it('sieć, konfiguracja, usługi Google', () => {
    expect(loginErrorText({ code: 'auth/network-request-failed', message: 'Firebase: Error (auth/network-request-failed).' })).toMatch(/internetem/);
    expect(loginErrorText({ code: '7', message: 'NETWORK_ERROR' })).toMatch(/internetem/);
    expect(loginErrorText({ code: '10', message: 'DEVELOPER_ERROR' })).toMatch(/autorowi/);
    expect(loginErrorText({ code: 'PLAY_SERVICES_NOT_AVAILABLE', message: 'x' })).toMatch(/Usług Google Play/);
  });
  it('nieznany błąd zostaje widoczny', () => {
    expect(loginErrorText(new Error('coś dziwnego'))).toBe('Błąd logowania: coś dziwnego');
  });
});
