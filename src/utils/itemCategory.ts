import type { CategoryRule } from '@/types/categoryRules';
import type { ReceiptItem } from '@/types/finances';
import { normText, ruleForItem, ruleForStore } from './categoryRules';
import { NON_FOOD_ITEM_TAGS } from './nonFood';
import { splitGlued } from './receiptParser';

/**
 * Kategoria rzeczy, które nie są jedzeniem, z nazwy na paragonie (2026-12-29). Wyrażenia bez polskich znaków (`normText`),
 * kolejność = pierwszeństwo. Tylko słowa, które nie pasują do jedzenia (`itemCategory.test.ts` sprawdza cały słownik jedzenia).
 * „Części” i „Paliwo” celowo nie: część sama doliczyłaby się do kosztów auta (także koło od roweru), a paliwo rozpoznaje stacja.
 */
const SKIP = /spryskiwacz|chlodnic|hamulc|samochod|\bauto\b|motocykl|rower|zaplonow|silnikow|\bh[1-9]1?\s?(?:12v|55w)|kaucj/;
const WORDS: [string, RegExp][] = [
  ['zwierzęta', /whiskas|pedigree|friskies|purina|dreamies|\bsheba\b|\bkarma\b|zwirek|dla (?:psa|psow|kota|kotow)\b|\b(?:psi|koci)\w* przysmak/],
  ['prezenty', /papier (?:ozdob|prezent|do pakow)|tor(?:ba|ebka) (?:prezent|ozdob)|kartka (?:okolic|urodzin|swiat)/],
  ['zdrowie', /\bapap\b|ibuprom|\bibum\b|nurofen|paracetamol|aspiryn|gripex|theraflu|strepsils|rutinoscorbin|magne b6|syrop na kasz|krople do (?:nosa|oczu|uszu)|plastry? (?:opatr|na odcis|z opatr)|\bbandaz|termometr|test ciaz|(?:witamin|magnez|cynk|omega)\w*.*(?:\d+ ?tabl|\d+ ?kaps)|woda utlen/],
  ['higiena', /mydl|szampon|odzywka do wl|farba do wl|(?:lakier|pianka|zel|guma) do (?:wl|paz|gol|ukl)|dezodor|antypersp|(?:zel|plyn)\w* (?:pod|p\/) ?prys|zel (?:do mycia|do higieny|kapiel)|plyn (?:do ust|do kap|do demak|do higieny|do soczew|micelar)|pasta do zeb|szczoteczk|nic dent|krem do (?:rak|twarzy|stop|golen|ciala|opal)|balsam (?:do|po)\b|podpask|tampon|wkladki hig|pieluch|pampers|chustecz|papier(?:u)? ?toal|pap\.? ?toal|patyczki (?:hig|kosm|do uszu)|platki kosm|wacik|maszynk\w* do gol|gillette|perfum|woda (?:toal|perf|kolon)|pomadka ochr|szmink|tusz do rzes|mascara|\bmasc ?bell|colgate|elmex|sensodyn|blend.?a.?med|rexona|\bnivea|garnier|prezerwatyw|\bdurex/],
  ['chemia', /domestos|\bpersil|\bvizir|\blenor|\bcillit|\bludwik\b|\bsomat\b|\bvanish\b|\bcalgon|pink ?stuff|\bariel\b|kret do rur|(?:do|d\.) ?(?:prania|plukania|zmywar|czyszcz|naczyn|szyb|podlog|wc)|kostk\w* wc|odplamiacz|wybielacz|odkamieniacz|zmywak|\bgabk[ai]\b|scier(?:ka|ki|eczk)|odswiezacz pow|air ?wick|proszek\w* do pr/],
  ['ubrania', /\bspodni|\bspodenk|\bkoszul|\bbluz[aky]\b|\bbluza|\bsweter|\bkurtk|skarpet|\bbuty\b|obuwi|\bmajtk|bokserk|\bslipy\b|biustonosz|rajstop|leg(?:g)?ins|\bsukienk|\bspodnic|\bczapk[ai]\b|\bszalik|\brekawiczki(?! (?:jedn|lateks|nitryl|rob))|\bpizam|\bkapcie|trampki|sneakers|\bt-?shirt|\bdres(?:y|owe?)?\b|\bjeans/],
  ['elektronika', /\bkabel|ladowark|sluchawk|\bbateri[ae]\b(?!.*(?:umyw|zlew|wann|prysz))|powerbank|pendrive|microsd|karta pam|\bhdmi\b|\busb\b|przedluzacz|\bpilot do tv/],
  ['hobby', /\bksiazk[ai]\b|\bpuzzle\b|gra planszow|\blego\b|\bfarbki\b|\bkredki\b|\bgazeta\b/],
  ['remont', /\bwkret|\bsrub[ay]\b|srubokret|nakretk|gwozdz|\bwiertl|\bkolano (?:nak|\d|pcv|mos|hydr)|\bkolanko\b|\bredukcja \d|\bzawor|\bsyfon\b|ksztalto[wu]|\brura (?:pcv|\d)|\bfarba\b|\bsilikon|tasma (?:mal|izol|teflon|dwust)|\bklej\b|pianka mont|wklad do filtr|uszczelniacz|\bgips|\bcement|zaprawa (?:mur|klej)|kolk\w* rozpor|papier scier|\bpedzel|walek mal|\bmlotek|panel\w* podl|klucz (?:plask|nasad|nastaw|imbus)|kombinerk/],
  ['ogród', /doniczk|ziemia (?:uniw|do kw|ogrod)|\bnawoz|nasiona (?:traw|kwiat)|\bkonewk|\bsekator|storczyk|\bsadzonk|\bkwiaty (?:cie|don)|waz ogrod/],
  ['dom', /\btorb[ay] (?:pap|zakup|folio|na zak|jedn|biod|wielo)|reklamowk|serwetk|recznik|worki? (?:na sm|smiec|na odp|\d+ ?l)|folia (?:alum|spoz|malar)|papier do piecz|zarowk|\bswiec(?:a|e|zka|zki)\b|\bzapalk|zapalnicz|patelni|\bgarnek|\bposciel|\bposzewk|\bobrus|tasma (?:kl|pak)|\bmop\b|\bwieszak/],
];

/** Kategoria z listy użytkownika albo undefined; ukryta w Ustawieniach kategoria też nie wraca. */
export function guessItemCategory(name: string): string | undefined {
  const n = normText(splitGlued(name));
  if (n.length < 3 || SKIP.test(n)) return undefined;
  const hit = WORDS.find(([, re]) => re.test(n))?.[0];
  return hit && NON_FOOD_ITEM_TAGS.includes(hit) ? hit : undefined;
}

/** Czy podpowiadać dla tej pozycji: reguła usera (dla pozycji albo dla całego sklepu) jest ważniejsza. */
export function autoItemCategory(it: Pick<ReceiptItem, 'name' | 'kind'>, store: string | undefined, rules: CategoryRule[]): string | undefined {
  if (it.kind === 'deposit' || ruleForItem(it.name, rules) || ruleForStore({ storeName: store, note: '' }, rules)?.kind === 'var') return undefined;
  return guessItemCategory(it.name);
}
