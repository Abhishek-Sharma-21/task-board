export const COLORS = {
  bg: '#F8F8FB',
  background: '#F8F8FB',
  surface: '#FFFFFF',
  surfaceMuted: '#F3F4F9',
  surfaceLavender: '#EEEDFB',
  border: '#E7E9F2',
  borderSoft: '#EFEFF5',
  // Aligned with web (frontend/src/styles/index.css): --primary / hover / soft, flat (no gradients).
  primary: '#4F46E5',
  primaryPressed: '#4338CA',
  primarySoft: '#EEEDFB',
  text: '#181A2A',
  textSecondary: '#4B506B',
  textMuted: '#787E99',
  danger: '#E11D48',
  dangerSoft: '#FFE8EE',
  warning: '#EA580C',
  warningSoft: '#FFF1E6',
  info: '#2563EB',
  infoSoft: '#EAF2FF',
  success: '#16A34A',
  successSoft: '#E9FBF0',
  teal: '#0D9488',
  tealSoft: '#E6F9F6',
  overlay: 'rgba(20, 22, 38, 0.45)',
} as const;

/** Any palette with the same token names as COLORS (light/dark). */
export type ThemeColors = { [K in keyof typeof COLORS]: string };

/** Dark-mode palette: same semantic tokens, tuned for dark surfaces.
 *  Accents are brightened one step so text/icons keep contrast on dark. */
export const DARK_COLORS: ThemeColors = {
  bg: '#0E1016',
  background: '#0E1016',
  surface: '#171A22',
  surfaceMuted: '#1F232E',
  surfaceLavender: '#232038',
  border: '#2A2F3D',
  borderSoft: '#252A36',
  primary: '#6366F1',
  primaryPressed: '#4F46E5',
  primarySoft: '#262A4A',
  text: '#F1F2F8',
  textSecondary: '#A8AEC2',
  textMuted: '#7C849C',
  danger: '#FB7185',
  dangerSoft: '#3A1F2A',
  warning: '#FB923C',
  warningSoft: '#3A2A1A',
  info: '#60A5FA',
  infoSoft: '#1E2A44',
  success: '#4ADE80',
  successSoft: '#15301F',
  teal: '#2DD4BF',
  tealSoft: '#12302C',
  overlay: 'rgba(0, 0, 0, 0.6)',
};

export const RADIUS = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
  full: 999,
} as const;

export const CARD_SHADOW = {
  shadowColor: '#181A2A',
  shadowOffset: { width: 0, height: 3 },
  shadowOpacity: 0.05,
  shadowRadius: 10,
  elevation: 2,
} as const;

/** Dark cards need a slightly stronger lift against the dark background. */
export const DARK_CARD_SHADOW = {
  shadowColor: '#000000',
  shadowOffset: { width: 0, height: 3 },
  shadowOpacity: 0.35,
  shadowRadius: 10,
  elevation: 2,
} as const;
