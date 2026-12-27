/** Pliki .docx do testów odczytu, także e2e. Wyłącznie dane fikcyjne. */
import { strToU8, zipSync } from 'fflate';

const REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const WML = 'application/vnd.openxmlformats-officedocument.wordprocessingml';

export const bieg = (tekst: string, format = '') =>
  `<w:r>${format && `<w:rPr>${format}</w:rPr>`}<w:t xml:space="preserve">${tekst}</w:t></w:r>`;
export const akapit = (srodek: string) => `<w:p>${srodek}</w:p>`;
export const zdanie = (tekst: string) => akapit(bieg(tekst));
export const tabela = (tekst: string) => `<w:tbl><w:tr><w:tc>${zdanie(tekst)}</w:tc></w:tr></w:tbl>`;
export const wstawione = (tekst: string) => akapit(`<w:ins w:id="1" w:author="Osoba przykładowa">${bieg(tekst)}</w:ins>`);
export const usuniete = (tekst: string) =>
  akapit(`<w:del w:id="2" w:author="Osoba przykładowa"><w:r><w:delText>${tekst}</w:delText></w:r></w:del>`);
export const ukryte = (tekst: string) => akapit(bieg(tekst, '<w:vanish/>'));
/** Word zapisuje pole tekstowe dwa razy: nowym sposobem i zapasowo. */
export const poleTekstowe = (tekst: string) => {
  const pole = `<w:txbxContent>${zdanie(tekst)}</w:txbxContent>`;
  return akapit(
    `<w:r><mc:AlternateContent><mc:Choice Requires="wps">${pole}</mc:Choice><mc:Fallback>${pole}</mc:Fallback></mc:AlternateContent></w:r>`,
  );
};

export const naglowek = (tekst: string) => `<w:hdr>${zdanie(tekst)}</w:hdr>`;
export const stopka = (tekst: string) => `<w:ftr>${zdanie(tekst)}</w:ftr>`;
export const przypisy = (tekst: string) =>
  `<w:footnotes><w:footnote w:type="separator" w:id="-1"><w:p><w:r><w:separator/></w:r></w:p></w:footnote><w:footnote w:id="1">${zdanie(tekst)}</w:footnote></w:footnotes>`;
export const komentarze = (tekst: string) => `<w:comments><w:comment w:id="1">${zdanie(tekst)}</w:comment></w:comments>`;
export const relacje = (...lista: [typ: string, cel: string, tryb?: 'External'][]) =>
  `<Relationships>${lista
    .map(([typ, cel, tryb], i) => `<Relationship Id="rId${i + 1}" Type="${REL}/${typ}" Target="${cel}"${tryb ? ` TargetMode="${tryb}"` : ''}/>`)
    .join('')}</Relationships>`;
export const ZALACZNIK = { 'word/_rels/document.xml.rels': relacje(['oleObject', 'embeddings/oleObject1.bin']) };

/** Plik z treścią i dodatkowymi częściami, np. `word/footer1.xml`; rodzaj części wynika z nazwy. */
export function plikDocx(tresc: string, inne: Record<string, string> = {}, glowna = 'document'): Uint8Array {
  const typy = Object.keys(inne)
    .filter((n) => /^word\/[^/]+\.xml$/.test(n))
    .map((n) => {
      const rodzaj = n.slice('word/'.length, -'.xml'.length).replace(/\d+$/, '');
      return `<Override PartName="/${n}" ContentType="${WML}.${rodzaj}+xml"/>`;
    })
    .join('');
  const pliki = {
    '[Content_Types].xml': `<Types><Override PartName="/word/document.xml" ContentType="${WML}.${glowna}.main+xml"/>${typy}</Types>`,
    'word/document.xml': `<?xml version="1.0"?><w:document><w:body>${tresc}</w:body></w:document>`,
    ...inne,
  };
  return zipSync(Object.fromEntries(Object.entries(pliki).map(([n, t]) => [n, strToU8(t)])));
}
