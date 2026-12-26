import { isLoosePkg, isChatApp } from '@/utils/bankNotification';
import { maskNotif } from '@/utils/bankMissed';
import { transactionsCsv } from '@/utils/csvExport';

describe('prywatność: maskowanie, źródło powiadomienia, CSV', () => {
  it('SMS, poczta i sklepy nigdy automatem; bank i nieznana appka bez zmian', () => {
    for (const p of ['com.google.android.apps.messaging', 'com.samsung.android.messaging', 'com.android.mms', 'pl.wp.wppoczta', 'com.yahoo.mobile.client.android.mail', 'com.android.chrome', 'pl.allegro']) expect([p, isLoosePkg(p)]).toEqual([p, true]);
    for (const p of ['pl.pekao24.peopay', 'com.revolut.revolut', 'pl.nieznany.bank', null]) expect([p, isLoosePkg(p)]).toEqual([p, false]);
    expect(isChatApp('com.whatsapp')).toBe(true);
  });
  it('kod ze spacją znika cały, kwota po kodzie zostaje', () => {
    expect(maskNotif('', 'Kod: 482 913')).not.toMatch(/482|913/);
    expect(maskNotif('', 'Twój kod to 482-913')).not.toMatch(/482|913/);
    expect(maskNotif('BLIK', 'kod BLIK 123 456, przelew 1 250,00 zł')).toContain('1 250,00 zł');
    expect(maskNotif('', 'Zapłacono kodem BLIK 100,00 zł')).toContain('100,00 zł');
  });
  it('tekst jak formuła dostaje apostrof, kwota zostaje liczbą', () => {
    const e: any = { id: '1', type: 'expense', amount: 12.5, date: '2026-12-01', storeName: '=HYPERLINK("x")', description: '- chleb', tags: [], fvOverride: 'variable' };
    const row = transactionsCsv([e]).split('\r\n')[1];
    expect(row).toContain("'=HYPERLINK");
    expect(row).toContain("'- chleb");
    expect(row).toContain(';-12,50;');
  });
});
