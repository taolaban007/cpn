export const colors = {
  primary: '#0C7D41',
  primaryLight: '#ECFDF3',
  primaryDark: '#166534',
  accent: '#FEE800',
  background: '#F6F8F7',
  surface: '#FFFFFF',
  surfaceSubtle: '#F6F8F7',
  textPrimary: '#15241C',
  textSecondary: '#52616B',
  textMuted: '#78858C',
  border: '#DEE5E0',
  borderSubtle: '#E8EEEA',
  borderFocus: '#0C7D41',
  success: '#166534',
  successLight: '#ECFDF3',
  warning: '#854D0E',
  warningLight: '#FFF7DF',
  danger: '#B42318',
  dangerLight: '#FEF3F2',
  info: '#175C99',
  infoLight: '#ECFDF3',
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
    shadowColor: '#0C7D41',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 2,
  },
  md: {
    shadowColor: '#0C7D41',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 4,
  },
  lg: {
    shadowColor: '#0C7D41',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 8,
  },
} as const;
