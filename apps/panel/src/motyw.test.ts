import { kolory, pismo } from '@redacta/wyglad';
import { expect, it } from 'vitest';
import { motyw } from './motyw.ts';

it('motyw Fluent UI ma kolory i pismo z packages/wyglad', () => {
  expect(motyw).toMatchObject({
    fontFamilyBase: pismo.tekst,
    colorBrandBackground: kolory.akcent,
    colorBrandBackgroundHover: kolory.akcentHover,
    colorBrandForegroundLink: kolory.akcent,
    colorCompoundBrandStroke: kolory.akcent,
    colorNeutralForeground1: kolory.tekst,
    colorNeutralStroke1: kolory.obramowaniePola,
    colorNeutralStrokeAccessible: kolory.obramowaniePola,
    colorStrokeFocus2: kolory.fokusObrys,
    colorPaletteRedBorder2: kolory.blad,
  });
});
