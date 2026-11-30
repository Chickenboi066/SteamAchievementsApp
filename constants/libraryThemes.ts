export type LibraryThemeId = 'emerald' | 'steam' | 'midnight' | 'light' | 'cyberpunk';

export interface LibraryTheme {
  id: LibraryThemeId;
  name: string;
  description: string;
  background: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  accent: string;
  accentSoft: string;
  text: string;
  muted: string;
  warning: string;
}

export const LIBRARY_THEMES: LibraryTheme[] = [
  { id: 'emerald', name: 'Emerald', description: 'Vert profond', background: '#0D1410', surface: '#16221B', surfaceAlt: '#1D3A26', border: '#294333', accent: '#3FB950', accentSoft: '#173B25', text: '#E6F0E8', muted: '#91A397', warning: '#FBBF24' },
  { id: 'steam', name: 'Steam Classic', description: 'Bleu Steam', background: '#101923', surface: '#182635', surfaceAlt: '#203B53', border: '#2B4358', accent: '#66C0F4', accentSoft: '#19364B', text: '#E5F1FA', muted: '#91A8BA', warning: '#F4C96B' },
  { id: 'midnight', name: 'Midnight', description: 'Noir & violet', background: '#100E18', surface: '#1B1728', surfaceAlt: '#302342', border: '#3B2E50', accent: '#B794F4', accentSoft: '#302044', text: '#F1EAFB', muted: '#A69AB8', warning: '#F6C177' },
  { id: 'light', name: 'Light', description: 'Clair et épuré', background: '#F1F4F2', surface: '#FFFFFF', surfaceAlt: '#E3EEE7', border: '#D3DED7', accent: '#188447', accentSoft: '#DDF2E5', text: '#17251D', muted: '#66766C', warning: '#A66B00' },
  { id: 'cyberpunk', name: 'Cyberpunk', description: 'Néon & contraste', background: '#100D18', surface: '#21172B', surfaceAlt: '#38203D', border: '#56304F', accent: '#F472D0', accentSoft: '#45213E', text: '#FFF0FC', muted: '#B99BB8', warning: '#F9D66B' },
];

export const DEFAULT_LIBRARY_THEME: LibraryThemeId = 'emerald';
export const LIBRARY_THEME_STORAGE_KEY = 'steam-achievements-library-theme';

export function getLibraryTheme(id: LibraryThemeId): LibraryTheme {
  return LIBRARY_THEMES.find((theme) => theme.id === id) ?? LIBRARY_THEMES[0];
}
