/**
 * Synchronized with Smartpost Văn Minh palette (https://cpn-overview.vercel.app/don-hang/tao-don)
 */
export const colors = {
  primary: '#00674B',
  primaryLight: '#E7F4EE',
  primaryDark: '#004E3C',
  accent: '#FFDB4D',
  background: '#F4F7F6',
  surface: '#FFFFFF',
  surfaceSubtle: '#F4F7F6',
  textPrimary: '#182F32',
  textSecondary: '#3D5553',
  textMuted: '#5B716C',
  border: '#E4EAE7',
  borderSubtle: '#E6ECEA',
  borderFocus: '#00674B',
  success: '#058464',
  successLight: '#E0F4EB',
  warning: '#8A5A00',
  warningLight: '#FFF1CC',
  danger: '#D4483A',
  dangerLight: '#FFE6E1',
  info: '#3F7FD6',
  infoLight: '#E4EEFF',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const borderRadius = {
  sm: 6,
  md: 10,
  lg: 14,
  xl: 18,
  full: 9999,
} as const;

export const shadows = {
  sm: {
    shadowColor: '#182F32',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  md: {
    shadowColor: '#182F32',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 4,
  },
  lg: {
    shadowColor: '#182F32',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 8,
  },
} as const;
