import { incomeCategoryOf, INCOME_META } from './incomeCategory';
import type { Expense } from '@/types/finances';
import { fvSplitOf, isOwnTransfer } from './fixedVariable';
import { isLinkedIncome, refundOf } from './refund';
import { variableSplitOf, EXPENSE_CATEGORY_META, UNCATEGORIZED } from './expenseCategory';

// Eksport transakcji do CSV (2026-11-14) — pod polskiego Excela: średnik, przecinek
// dziesiętny, BOM (polskie znaki), daty RRRR-MM-DD. Jeden wiersz = jedna transakcja,
// pozycje paragonu w ostatniej kolumnie. Testy: __tests__/csvExport.test.ts.
const PAY: Record<string, string> = { cash: 'gotówka', card: 'karta', blik: 'BLIK', transfer: 'przelew' };
const num = (n: number) => (Math.round(n * 100) / 100).toFixed(2).replace('.', ',');

/** Tekst zaczynający się od = + - @ Excel czyta jako formułę („- chleb i masło” → błąd), więc dostaje apostrof. */
const asText = (v: string) => (/^\s*[=+\-@\t]/.test(v) ? `'${v.trim()}` : v);

export function csvCell(v: string): string {
  const s = v.replace(/\r?\n/g, ' ').trim();
  return /[;"]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function bucket(e: Expense): string {
  if (isOwnTransfer(e)) return 'przelew/pominięte';
  if (e.type === 'income') return 'przychód';
  const s = fvSplitOf(e);
  const parts = [s.fixed > 0 && 'stałe', s.food > 0 && 'jedzenie', s.variable > 0 && 'zmienne'].filter(Boolean);
  return parts.length ? parts.join('+') : 'przelew/pominięte';
}

function categories(e: Expense): string {
  if (isOwnTransfer(e)) return '';
  if (e.type === 'income') return INCOME_META[incomeCategoryOf(e)]?.label ?? '';
  const tags = [...variableSplitOf(e).keys()].filter((t) => t !== UNCATEGORIZED);
  return tags.map((t) => EXPENSE_CATEGORY_META[t]?.label ?? t).join(', ');
}

// Opis (wolny tekst usera) i zwrot pod wydatek (2026-12-20, utils/refund.ts): wydatek — ile oddano,
// przychód — za który wydatek. Kwota zostaje surowa, jak w banku.
function refundCell(e: Expense, byId: Map<string, Expense>): string {
  if (e.type === 'expense') { const r = refundOf(e); return r > 0 ? num(r) : ''; }
  const t = isLinkedIncome(e) && e.linkedTo ? byId.get(e.linkedTo) : undefined;
  return t ? `za: ${t.storeName || t.note || 'wydatek'} ${t.date.slice(0, 10)}` : '';
}

export function transactionsCsv(expenses: Expense[]): string {
  const head = ['Data', 'Typ', 'Nazwa', 'Kwota', 'Koszyk', 'Kategorie', 'Opis', 'Zwrot', 'Płatność', 'Tagi', 'Pozycje'];
  const byId = new Map(expenses.map((e) => [e.id, e]));
  const rows = [...expenses].sort((a, b) => a.date.localeCompare(b.date)).map((e) => [
    e.date,
    e.type === 'income' ? 'przychód' : 'wydatek',
    asText(e.storeName || e.note || ''),
    num(e.type === 'income' ? e.amount : -e.amount),
    bucket(e),
    categories(e),
    asText([e.description?.trim(), e.storeName && e.note && e.note !== e.storeName ? e.note : ''].filter(Boolean).join(' · ')),
    refundCell(e, byId),
    e.paymentMethod ? PAY[e.paymentMethod] ?? e.paymentMethod : '',
    asText(e.tags.join(', ')),
    asText((e.receiptItems ?? []).filter((i) => !i.excluded).map((i) => `${i.name} ${num(i.price)}${i.discount ? ` (−${num(i.discount)})` : ''}`).join(' | ')),
  ].map((c) => csvCell(String(c))).join(';'));
  return `﻿${[head.join(';'), ...rows].join('\r\n')}\r\n`;
}

export function csvFileName(now: Date, label = 'transakcje'): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `sapp-${label}-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}.csv`;
}
