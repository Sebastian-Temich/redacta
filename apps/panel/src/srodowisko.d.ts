declare const __SENTRY_DSN__: string;
/** Ekran „Próba” jest w wersji: `pnpm dev`, `pnpm proba` i `pnpm proba:siec`. */
declare const __PROBA__: boolean;
/** Adres, na który idą prośby o dostęp i odnowienie licencji (REDACTA_ADRES_ISKT). */
declare const __ADRES_ISKT__: string;

// pdfmake nie ma typów; opisujemy tylko to, czego używa panel.
declare module 'pdfmake/build/pdfmake.js' {
  const pdfMake: {
    addVirtualFileSystem(pliki: Record<string, string>): void;
    createPdf(definicja: {
      compress?: boolean;
      info?: { title: string };
      content: { text: string; fontSize?: number }[];
    }): { getBlob(): Promise<Blob> };
  };
  export default pdfMake;
}
declare module 'pdfmake/build/vfs_fonts.js' {
  const czcionki: Record<string, string>;
  export default czcionki;
}
