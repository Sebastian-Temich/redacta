import { createLightTheme, type BrandVariants, type Theme } from '@fluentui/react-components';
import { kolory, pismo, promienie } from '@redacta/wyglad';

// Fluent bierze główny przycisk ze stopnia 80, a jasne tła ze 160. Stopnie bez nazwy to odcienie pośrednie.
const zielen: BrandVariants = {
  10: '#040A05',
  20: '#081309',
  30: '#0B1F0F',
  40: '#0E2A14',
  50: '#102D16',
  60: '#123218',
  70: '#14361B',
  80: kolory.akcent,
  90: kolory.akcentHover,
  100: '#3D7243',
  110: '#4D804F',
  120: '#6A9562',
  130: kolory.zielen,
  140: '#A9C39F',
  150: kolory.linia,
  160: kolory.tloJasne,
};

/** Motyw Fluent UI z wartości wspólnych dla trzech aplikacji (ADR-007). */
export const motyw: Theme = {
  ...createLightTheme(zielen),
  fontFamilyBase: pismo.tekst,
  borderRadiusMedium: promienie.pole,

  colorNeutralForeground1: kolory.tekst,
  colorNeutralForeground2: kolory.tekstDrugi,
  colorNeutralForeground3: kolory.tekstDrugi,
  colorBrandForegroundLink: kolory.akcent,
  colorBrandForegroundLinkHover: kolory.akcentHover,
  colorBrandBackgroundHover: kolory.akcentHover,

  // Obramowanie pól i drugiego przycisku; „Accessible” to dolna krawędź pola i kółko wyboru.
  colorNeutralStroke1: kolory.obramowaniePola,
  colorNeutralStroke1Hover: kolory.obramowaniePola,
  colorNeutralStroke1Pressed: kolory.obramowaniePola,
  colorNeutralStroke1Selected: kolory.obramowaniePola,
  colorNeutralStrokeAccessible: kolory.obramowaniePola,
  colorNeutralStrokeAccessibleHover: kolory.obramowaniePola,
  colorNeutralStrokeAccessiblePressed: kolory.obramowaniePola,
  colorNeutralStroke2: kolory.linia,
  colorStrokeFocus2: kolory.fokusObrys,

  colorPaletteRedForeground1: kolory.blad,
  colorPaletteRedBorder2: kolory.blad,
};
