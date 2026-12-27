declare const __SENTRY_DSN__: string;
/** Ekran „Próba” jest w wersji: `pnpm dev`, `pnpm proba` i `pnpm proba:siec`. */
declare const __PROBA__: boolean;
/** Adres, na który idą prośby o dostęp i odnowienie licencji (REDACTA_ADRES_ISKT). */
declare const __ADRES_ISKT__: string;

// pdfmake nie ma typów; opisujemy tylko to, czego używa panel.
declare module 'pdfmake/build/pdfmake.js' {
  export interface TrescPdf {
    text?: string | TrescPdf[];
    stack?: TrescPdf[];
    svg?: string;
    width?: number;
    /** Całość na jednej stronie. */
    unbreakable?: boolean;
    style?: string;
    fontSize?: number;
    bold?: boolean;
    color?: string;
    background?: string;
    margin?: number[];
    lineHeight?: number;
  }
  const pdfMake: {
    addVirtualFileSystem(pliki: Record<string, string>): void;
    createPdf(definicja: {
      compress?: boolean;
      pageSize?: 'A4';
      pageMargins?: number[];
      language?: string;
      info?: { title: string };
      defaultStyle?: TrescPdf;
      styles?: Record<string, TrescPdf>;
      content: TrescPdf[];
      footer?: (strona: number, stron: number) => TrescPdf;
    }): { getBlob(): Promise<Blob> };
  };
  export default pdfMake;
}
declare module 'pdfmake/build/vfs_fonts.js' {
  const czcionki: Record<string, string>;
  export default czcionki;
}
