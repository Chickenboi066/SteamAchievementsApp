/**
 * Shared visual foundation for SteamAchievementsApp.
 * Keep reusable design values here so every screen uses the same visual language.
 */
export const STEAM_CLASSIC = {
  colors: {
    background: '#101923',
    surface: '#182635',
    surfaceElevated: '#203B53',
    surfaceOverlay: '#142130',
    border: '#2B4358',
    accent: '#66C0F4',
    accentSoft: '#19364B',
    text: '#E5F1FA',
    muted: '#91A8BA',
    success: '#35C979',
    warning: '#F4C96B',
    danger: '#F87171',
    white: '#FFFFFF',
    black: '#000000',
    transparent: 'transparent',
  },
  spacing: {
    xxs: 2,
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 20,
    xxl: 24,
    section: 32,
  },
  radius: {
    sm: 6,
    md: 10,
    lg: 14,
    xl: 18,
    pill: 999,
  },
  typography: {
    caption: 10,
    small: 12,
    body: 14,
    subtitle: 16,
    title: 22,
    display: 30,
  },
  layout: {
    contentMaxWidth: 1200,
    compactBreakpoint: 600,
    wideBreakpoint: 900,
  },
} as const;

export type SteamClassicTheme = typeof STEAM_CLASSIC;
