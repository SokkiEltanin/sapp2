// Gwarancje i zwroty (2027-01-01). Zdjęcie paragonu NIE jest częścią wpisu: leży tylko w telefonie (services/warrantyPhotos.ts).
export interface Warranty {
  id: string;
  name: string;
  bought: string;        // YYYY-MM-DD
  until?: string;        // koniec gwarancji
  returnUntil?: string;  // ostatni dzień na zwrot
  price?: number;
  store?: string;
  expenseId?: string;
  createdAt: string;
  updatedAt: string;
}
