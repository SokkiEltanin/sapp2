// Źródła ciekawostek po angielsku (2026-12-30): nazwy prac zostają, tłumaczymy tylko polskie wstawki.
// Nowa wstawka w polu `src` = dopisz tutaj; pilnuje `__tests__/factViz.test.ts`.
const PHRASES: [string, string][] = [
  ['Przegląd: ', 'Review: '], ['normy oświetlenia PN-EN 12464-1', 'lighting standard EN 12464-1'], ['podręczniki fizjologii', 'physiology textbooks'],
  ['historia Gorilla Glass', 'history of Gorilla Glass'], ['układ okresowy pochodzenia pierwiastków', 'periodic table of element origins'],
  ['Zasady termodynamiki (obniżenie temperatury topnienia roztworu)', 'Thermodynamics (freezing-point depression)'], ['wytyczne dla Polski', 'guidelines for Poland'],
  ['Śląskie Centrum Chorób Serca', 'Silesian Centre for Heart Diseases'], ['Muzeum Bursztynu w Gdańsku', 'Museum of Amber in Gdańsk'], ['Muzeum Historii Polski', 'Polish History Museum'],
  ['Tajwan', 'Taiwan'], ['Narodowe Centrum Krwi', 'National Blood Centre (Poland)'], ['Rozporządzenie MZ w sprawie leczenia krwią', 'Polish Health Ministry regulation on blood treatment'],
  ['Państwowa Agencja Atomistyki, Raport roczny 2023', 'National Atomic Energy Agency (Poland), annual report 2023'], ['sonifikacja 2022', 'sonification 2022'], ['pomiar Everestu 2020', 'Everest survey 2020'],
  ['jądro Linux 5.6', 'Linux kernel 5.6'], ['dokumentacja MySQL', 'MySQL documentation'], ['badanie SSaSS', 'SSaSS trial'], ['poradniki o ciśnieniu', 'pressure guides'], ['regulamin ONZ nr 141', 'UN Regulation No. 141'],
  ['replikacja', 'replication'], ['aukcja 2021', 'auction 2021'], ['marzec 2018', 'March 2018'], ['fizyka 2014', 'Physics 2014'], ['norma EN 10088', 'standard EN 10088'], ['Regulamin EKG ONZ nr 43', 'UN ECE Regulation No. 43'],
  ['Uniwersytet w Bonn', 'University of Bonn'], ['Uniwersytet Cambridge', 'University of Cambridge'], ['Raport komisji J. L. Lionsa', 'Inquiry Board report (J. L. Lions)'],
  ['europejskie stowarzyszenie producentów detergentów', 'European detergent makers’ association'], ['biografia W. Forssmanna', 'biography of W. Forssmann'], ['Księga Rodowodowa Żubrów', 'European Bison Pedigree Book'], ['Polskie Radio', 'Polish Radio'],
  ['Polskie Archiwum Medycyny Wewnętrznej', 'Polish Archives of Internal Medicine'],
  ['Państwowa Straż Pożarna: sezony grzewcze', 'State Fire Service (Poland): heating seasons'],
  ['komunikat o wykryciu cieczy', 'liquid-detection alert'],
];

export function srcEn(src: string): string {
  let s = src;
  for (const [pl, en] of PHRASES) s = s.split(pl).join(en);
  return s.replace(/ i in\./g, ' et al.').replace(/ i /g, ' and ').replace(/„/g, '“');
}
