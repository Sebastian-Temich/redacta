/** Wariant C: suma obu źródeł, jedna pozycja na miejsce (karta W-09, R9). */
import { nachodza, type Span } from './typy.ts';

/**
 * Pozycje z modelu, których reguły nie dopuściłyby z samego kształtu: „numer” bez cyfr albo z ukośnikiem
 * (sygnatura sprawy, numer faktury) i „osoba” bez żadnej wielkiej litery („adw.”, „pan”).
 */
export function odrzucOczywisteBledy(tekst: string, model: Span[]): Span[] {
  return model.filter((s) => {
    const wartosc = tekst.slice(s.start, s.end);
    if (s.typ === 'OSOBA') return /\p{Lu}/u.test(wartosc);
    if (s.typ !== 'NUMER' || wartosc.includes('@')) return true;
    // Cały ciąg bez odstępów, bo model potrafi wskazać tylko „452” z „452/25”.
    const przed = tekst.slice(0, s.start).match(/\S*$/)![0];
    const po = tekst.slice(s.end).match(/^\S*/)![0];
    return /\d/.test(wartosc) && !(przed + wartosc + po).includes('/');
  });
}

export function polacz(reguly: Span[], model: Span[]): Span[] {
  const wszystkie = [...reguly.map((s) => ({ ...s, regula: true })), ...model.map((s) => ({ ...s, regula: false }))].sort(
    (a, b) => a.start - b.start || b.end - a.end,
  );
  const grupy: { zakres: { start: number; end: number }; czlony: typeof wszystkie }[] = [];
  for (const s of wszystkie) {
    const g = grupy.at(-1);
    if (g && nachodza(g.zakres, s)) {
      g.zakres.end = Math.max(g.zakres.end, s.end);
      g.czlony.push(s);
    } else grupy.push({ zakres: { start: s.start, end: s.end }, czlony: [s] });
  }
  return grupy.map(({ zakres, czlony }) => {
    const numer = czlony.find((c) => c.regula && c.typ === 'NUMER');
    const najdluzszy = czlony.reduce((a, b) => (b.end - b.start > a.end - a.start ? b : a));
    return { ...zakres, typ: (numer ?? najdluzszy).typ };
  });
}
