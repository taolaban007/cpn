/**
 * Synchronized with Smartpost Văn Minh palette (https://cpn-overview.vercel.app/don-hang/tao-don)
 */
export const colors = {
  primary: {
    50: '#E7F4EE',
    100: '#E0F4EB',
    200: '#B9E2D2',
    300: '#6FC2A6',
    400: '#29AE86',
    500: '#007652',
    600: '#00674B',
    700: '#004E3C',
    800: '#003D2F',
    900: '#182F32',
  },
  secondary: {
    50: '#FDF6E3',
    100: '#FFF1CC',
    200: '#FFE99A',
    300: '#FFE066',
    400: '#FFDB4D',
    500: '#FFDB4D',
    600: '#F5CB25',
    700: '#E0A020',
    800: '#8A5A00',
    900: '#182F32',
  },
  background: {
    default: '#F4F7F6',
    subtle: '#E7F4EE',
    elevated: '#FFFFFF',
  },
  surface: {
    default: '#FFFFFF',
    subtle: '#F4F7F6',
    tint: '#E7F4EE',
  },
  text: {
    primary: '#182F32',
    secondary: '#3D5553',
    muted: '#5B716C',
    inverse: '#FFFFFF',
  },
  border: {
    default: '#E4EAE7',
    subtle: '#E6ECEA',
    strong: '#CFDAD5',
    focus: '#00674B',
  },
  success: {
    soft: '#E0F4EB',
    default: '#058464',
    strong: '#004E3C',
  },
  warning: {
    soft: '#FFF1CC',
    default: '#E0A020',
    strong: '#8A5A00',
  },
  danger: {
    soft: '#FFE6E1',
    default: '#D4483A',
    strong: '#B9392A',
  },
  info: {
    soft: '#E4EEFF',
    default: '#3F7FD6',
    strong: '#2A61AB',
  },
} as const;

export const semanticColors = {
  primary: colors.primary[600],
  primarySoft: colors.primary[700],
  primaryMuted: colors.primary[500],
  secondary: colors.secondary[500],

  background: colors.background.default,
  backgroundSubtle: colors.background.subtle,
  surface: colors.surface.default,
  surfaceSubtle: colors.surface.subtle,
  surfaceTint: colors.surface.tint,

  textPrimary: colors.text.primary,
  textSecondary: colors.text.secondary,
  textMuted: colors.text.muted,
  textInverse: colors.text.inverse,

  border: colors.border.default,
  borderSubtle: colors.border.subtle,
  borderStrong: colors.border.strong,
  borderFocus: colors.border.focus,

  success: colors.success.default,
  successSoft: colors.success.soft,
  warning: colors.warning.default,
  warningSoft: colors.warning.soft,
  danger: colors.danger.default,
  dangerSoft: colors.danger.soft,
  info: colors.info.default,
  infoSoft: colors.info.soft,
} as const;
