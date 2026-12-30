import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import type { AstroIntegration } from 'astro';

/** Zapisuje `sitemap.xml` ze stronami bez `noindex`. Bez adresu publicznego mapa nie powstaje (W-25/K5). */
export function mapaStrony(): AstroIntegration {
  let adres: string | undefined;
  return {
    name: 'redacta-mapa-strony',
    hooks: {
      'astro:config:done': ({ config }) => {
        adres = config.site;
      },
      'astro:build:done': async ({ dir, pages }) => {
        if (!adres) return;
        const adresy: string[] = [];
        for (const { pathname } of pages) {
          const sciezka = pathname.replace(/\/$/, '');
          const html = await readFile(fileURLToPath(new URL(`${sciezka || 'index'}.html`, dir)), 'utf8');
          if (!/<meta name="robots" content="noindex"/.test(html)) adresy.push(new URL(`/${sciezka}`, adres).href);
        }
        const wpisy = adresy.sort().map((a) => `  <url><loc>${a}</loc></url>`);
        await writeFile(
          fileURLToPath(new URL('sitemap.xml', dir)),
          [
            '<?xml version="1.0" encoding="UTF-8"?>',
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
            ...wpisy,
            '</urlset>',
            '',
          ].join('\n'),
        );
      },
    },
  };
}
