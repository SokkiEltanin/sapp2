import type { Dict } from '../translate';

// Pojedyncze słowa podmieniane wewnątrz dowolnego napisu (daty złożone w kodzie: „16 grudnia”, „wt, 16 gru”).
export const WORDS: Dict = {
  'styczeń': 'January', 'luty': 'February', 'marzec': 'March', 'kwiecień': 'April', 'maj': 'May', 'czerwiec': 'June',
  'lipiec': 'July', 'sierpień': 'August', 'wrzesień': 'September', 'październik': 'October', 'listopad': 'November', 'grudzień': 'December',
  'Styczeń': 'January', 'Luty': 'February', 'Marzec': 'March', 'Kwiecień': 'April', 'Maj': 'May', 'Czerwiec': 'June',
  'Lipiec': 'July', 'Sierpień': 'August', 'Wrzesień': 'September', 'Październik': 'October', 'Listopad': 'November', 'Grudzień': 'December',
  'STYCZEŃ': 'JANUARY', 'LUTY': 'FEBRUARY', 'MARZEC': 'MARCH', 'KWIECIEŃ': 'APRIL', 'MAJ': 'MAY', 'CZERWIEC': 'JUNE',
  'LIPIEC': 'JULY', 'SIERPIEŃ': 'AUGUST', 'WRZESIEŃ': 'SEPTEMBER', 'PAŹDZIERNIK': 'OCTOBER', 'LISTOPAD': 'NOVEMBER', 'GRUDZIEŃ': 'DECEMBER',
  'stycznia': 'January', 'lutego': 'February', 'marca': 'March', 'kwietnia': 'April', 'maja': 'May', 'czerwca': 'June',
  'lipca': 'July', 'sierpnia': 'August', 'września': 'September', 'października': 'October', 'listopada': 'November', 'grudnia': 'December',
  'Stycznia': 'January', 'Lutego': 'February', 'Marca': 'March', 'Kwietnia': 'April', 'Maja': 'May', 'Czerwca': 'June',
  'Lipca': 'July', 'Sierpnia': 'August', 'Września': 'September', 'Października': 'October', 'Listopada': 'November', 'Grudnia': 'December',
  'styczniu': 'January', 'lutym': 'February', 'marcu': 'March', 'kwietniu': 'April', 'maju': 'May', 'czerwcu': 'June',
  'lipcu': 'July', 'sierpniu': 'August', 'wrześniu': 'September', 'październiku': 'October', 'listopadzie': 'November', 'grudniu': 'December',
  'Styczniu': 'January', 'Lutym': 'February', 'Marcu': 'March', 'Kwietniu': 'April', 'Maju': 'May', 'Czerwcu': 'June',
  'Lipcu': 'July', 'Sierpniu': 'August', 'Wrześniu': 'September', 'Październiku': 'October', 'Listopadzie': 'November', 'Grudniu': 'December',
  'sty': 'Jan', 'lut': 'Feb', 'mar': 'Mar', 'kwi': 'Apr', 'cze': 'Jun', 'lip': 'Jul', 'sie': 'Aug', 'wrz': 'Sep', 'paź': 'Oct', 'lis': 'Nov', 'gru': 'Dec',
  'STY': 'JAN', 'LUT': 'FEB', 'MAR': 'MAR', 'KWI': 'APR', 'CZE': 'JUN', 'LIP': 'JUL', 'SIE': 'AUG', 'WRZ': 'SEP', 'PAŹ': 'OCT', 'LIS': 'NOV', 'GRU': 'DEC',
  'poniedziałek': 'Monday', 'wtorek': 'Tuesday', 'środa': 'Wednesday', 'czwartek': 'Thursday', 'piątek': 'Friday', 'sobota': 'Saturday', 'niedziela': 'Sunday',
  'Poniedziałek': 'Monday', 'Wtorek': 'Tuesday', 'Środa': 'Wednesday', 'Czwartek': 'Thursday', 'Piątek': 'Friday', 'Sobota': 'Saturday', 'Niedziela': 'Sunday',
  'poniedziałki': 'Mondays', 'wtorki': 'Tuesdays', 'środy': 'Wednesdays', 'czwartki': 'Thursdays', 'piątki': 'Fridays', 'soboty': 'Saturdays', 'niedziele': 'Sundays',
  'środę': 'Wednesday', 'sobotę': 'Saturday', 'niedzielę': 'Sunday',
  'pon': 'Mon', 'wt': 'Tue', 'śr': 'Wed', 'czw': 'Thu', 'pt': 'Fri', 'sob': 'Sat', 'nd': 'Sun', 'ndz': 'Sun',
  'Pon': 'Mon', 'Wt': 'Tue', 'Śr': 'Wed', 'Czw': 'Thu', 'Pt': 'Fri', 'Sob': 'Sat', 'Nd': 'Sun', 'Ndz': 'Sun',
  'PON': 'MON', 'WT': 'TUE', 'ŚR': 'WED', 'CZW': 'THU', 'PT': 'FRI', 'SOB': 'SAT', 'ND': 'SUN', 'NDZ': 'SUN',
  'dziś': 'today', 'Dziś': 'Today', 'DZIŚ': 'TODAY', 'dzisiaj': 'today', 'Dzisiaj': 'Today',
  'wczoraj': 'yesterday', 'Wczoraj': 'Yesterday', 'jutro': 'tomorrow', 'Jutro': 'Tomorrow', 'pojutrze': 'in 2 days',
  // Kategorie i drobne słowa w złożonych wierszach („Zmienne · dziś”, „zegarek połączony”).
  'Stałe': 'Fixed', 'Zmienne': 'Variable', 'Jedzenie': 'Food', 'zegarek': 'watch', 'Zegarek': 'Watch',
  'temu': 'ago', 'dni': 'days', 'dzień': 'day', 'tydz.': 'wk', 'tyg.': 'wk', 'mies.': 'mo', 'godz.': 'h',
};
