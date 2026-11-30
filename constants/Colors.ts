import { STEAM_CLASSIC } from './designSystem';

const tintColorLight = '#2f95dc';

export default {
  light: {
    text: '#17251D',
    background: '#F1F4F2',
    tint: tintColorLight,
    tabIconDefault: '#66766C',
    tabIconSelected: tintColorLight,
  },
  dark: {
    text: STEAM_CLASSIC.colors.text,
    background: STEAM_CLASSIC.colors.background,
    tint: STEAM_CLASSIC.colors.accent,
    tabIconDefault: STEAM_CLASSIC.colors.muted,
    tabIconSelected: STEAM_CLASSIC.colors.accent,
  },
};
