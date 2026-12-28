import { cleanPhotoText, photoReceipts } from '@/utils/receiptPhotoText';
import { parseReceiptText } from '@/utils/receiptParser';

const ok = 'Sklep\nPARAGON FISKALNY\nMleko  3.49A\nChleb  4.51A\nSUMA PTU  1.00\nSUMA: PLN 8.00\nKarta:  8.00\n05-11-2026 10:00';
test('typowe pomyłki odczytu', () => {
  expect(cleanPhotoText('OBNIZKA  -6.308\nOBNIŽKA  1 36B\nSUMA  PLN 264 98\nDO ZAPKATY:  9.00\nPtatność  Karta płatnicza 36,93\nHot-dog  1 × 11,99  11,99c\nGolówka:  5.00'))
    .toBe('OBNIŻKA  -6.30B\nOBNIŻKA  1.36B\nSUMA  PLN 264.98\nDO ZAPŁATY:  9.00\nPłatność  Karta płatnicza 36,93\nHot-dog  1 × 11,99  11,99C\nGotówka:  5.00');
  expect(cleanPhotoText('Papryka 0.468\nJogurt 150 20')).toBe('Papryka 0.468\nJogurt 150 20'); // wagi i liczby w nazwach bez zmian
});
test('pewny tylko przy wydrukowanej sumie równej pozycjom', () => {
  expect(photoReceipts([ok])[0]).toMatchObject({ total: 8, items: 2, sure: true });
  expect(photoReceipts([ok.replace('4.51', '4.57')])[0].sure).toBe(false);
  expect(photoReceipts([ok.replace(/SUMA: .*\nKarta.*\n/, '')])[0]).toMatchObject({ total: 0, sure: false }); // suma nieczytelna
});
test('kilka na zdjęciu: wydruk niefiskalny odpada, pewny pierwszy, śmieci bez kwot znikają', () => {
  const nie = ok.replace('PARAGON FISKALNY', 'WYDRUK NIEFISKALNY');
  expect(photoReceipts([nie, ok])).toHaveLength(1);
  expect(photoReceipts([nie])).toHaveLength(1);
  expect(photoReceipts([ok.replace('4.51', '4.57'), ok, 'kellys\nbike']).map((x) => x.sure)).toEqual([true, false]);
});
test('Biedronka z kasy: ilość, rabat pod pozycją', () => {
  const t = 'JERONIMO MARTINS POLSKA S.A.\nNIP 7791011327\nPARAGON FISKALNY\nNazwa  PTU Ilość  Cena  Wartosc\nMleko UHT 3,2%  C2x  3,49  6,98\nRabat  -1,00\n5,98\nPomidor galązka  C 0,642 X  9,99  6,41\nŻel  A1X  14,99  14,99\nSPRZEDAŻ OPODATKOWANA A  14,99\nSUMA PTU  5,06\nSUMA PLN  27,38\nKarta płatnicza  27,38';
  const r = parseReceiptText(cleanPhotoText(t));
  expect(r.items.map((i) => [i.quantity, i.unitPrice, Math.round(i.price * 100) / 100])).toEqual([[2, 3.49, 5.98], [0.642, 9.99, 6.41], [1, 14.99, 14.99]]);
  expect(photoReceipts([t])[0].sure).toBe(true);
});
