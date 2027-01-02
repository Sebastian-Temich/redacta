/**
 * Punkt wejścia silnika reguł (ADR-006). Silnik nie zależy od Worda, sieci ani czasu,
 * dlatego ten pakiet nie ma typów DOM ani Node.
 */
export { akapityZTekstu, sprawdzDokument, type Polozenie, type Punkt, type WynikPunktu } from './szukanie.ts';
export * from './rozpoznanie.ts';
export * from './niedokonczone.ts';
export * from './przeglad.ts';
export * from './skrot.ts';
