import { createLightTheme, type BrandVariants, type Theme } from '@fluentui/react-components';

// Odcienie między zielenią logo (#163B1D) a jasną zielenią znaku (#86AA79).
const zielen: BrandVariants = {
  10: '#040A05',
  20: '#0A1C0E',
  30: '#0F2A14',
  40: '#133419',
  50: '#163B1D',
  60: '#1D4825',
  70: '#25562E',
  80: '#2F6438',
  90: '#3D7243',
  100: '#4D804F',
  110: '#5F8E5D',
  120: '#729C6B',
  130: '#86AA79',
  140: '#9FBC94',
  150: '#BACFB1',
  160: '#D7E3D1',
};

export const motyw: Theme = createLightTheme(zielen);
