import type { TrescPoradnika } from '../poradniki/typy.ts';

/** Dane strukturalne schema.org: artykuł i pytania. Bez autora i dat, bo nie ma ich na stronie. */
export const danePoradnika = ({ naglowek, opis, pytania }: TrescPoradnika) => ({
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Article',
      headline: naglowek,
      description: opis,
      inLanguage: 'pl',
      publisher: { '@type': 'Organization', name: 'ISKT' },
    },
    {
      '@type': 'FAQPage',
      mainEntity: pytania.map(({ pytanie, odpowiedz }) => ({
        '@type': 'Question',
        name: pytanie,
        acceptedAnswer: { '@type': 'Answer', text: odpowiedz },
      })),
    },
  ],
});
