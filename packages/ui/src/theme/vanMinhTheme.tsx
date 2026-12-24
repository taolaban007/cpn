import React from 'react';
import { App as AntdApp, ConfigProvider, type ThemeConfig } from 'antd';
import viVN from 'antd/locale/vi_VN';
import { Toaster, toast as vmToast } from 'sonner';

export { vmToast };

export const VM_SPACING = {
  tight: 8,
  standard: 16,
  wide: 24,
  section: 32,
} as const;

/**
 * 100% Exact Smartpost Văn Minh Palette (https://cpn-overview.vercel.app)
 */
export const VANMINH_COLORS = {
  primary: '#00674B',
  primaryHover: '#007652',
  primaryDeep: '#004E3C',
  primarySoft: '#E7F4EE',
  primaryBorder: '#B9E2D2',
  brandYellow: '#FFDB4D',
  brandYellowDeep: '#F5CB25',
  brandYellowSoft: '#FFE99A',
  bgLayout: '#F4F7F6',
  bgContainer: '#FFFFFF',
  bgSubtle: '#F4F7F6',
  textPrimary: '#182F32',
  textSecondary: '#3D5553',
  textMuted: '#5B716C',
  border: '#E4EAE7',
  borderStrong: '#CFDAD5',
  borderSubtle: '#E6ECEA',
  success: '#058464',
  warning: '#E0A020',
  warningText: '#8A5A00',
  warningTint: '#FFF1CC',
  error: '#D4483A',
  errorText: '#B9392A',
  errorTint: '#FFE6E1',
  info: '#3F7FD6',
  infoText: '#2A61AB',
  infoTint: '#E4EEFF',
} as const;

export const vanMinhAntdTheme: ThemeConfig = {
  token: {
    colorPrimary: VANMINH_COLORS.primary,
    colorInfo: VANMINH_COLORS.info,
    colorSuccess: VANMINH_COLORS.success,
    colorWarning: VANMINH_COLORS.warning,
    colorError: VANMINH_COLORS.error,
    colorBgLayout: VANMINH_COLORS.bgLayout,
    colorBgContainer: VANMINH_COLORS.bgContainer,
    colorBorder: VANMINH_COLORS.borderStrong,
    colorBorderSecondary: VANMINH_COLORS.border,
    colorText: VANMINH_COLORS.textPrimary,
    colorTextSecondary: VANMINH_COLORS.textSecondary,
    colorTextTertiary: VANMINH_COLORS.textMuted,
    marginXS: VM_SPACING.tight,
    marginSM: 12,
    margin: VM_SPACING.standard,
    marginMD: 20,
    marginLG: VM_SPACING.wide,
    paddingXS: VM_SPACING.tight,
    paddingSM: 12,
    padding: VM_SPACING.standard,
    paddingMD: 20,
    paddingLG: VM_SPACING.wide,
    borderRadius: 9,
    borderRadiusLG: 14,
    borderRadiusSM: 6,
    controlHeight: 38,
    fontSize: 14,
    fontFamily:
      "'Inter Variable', 'Inter', 'Be Vietnam Pro', system-ui, -apple-system, sans-serif",
    boxShadowSecondary: '0 1px 2px rgba(24, 47, 50, 0.06), 0 12px 32px -8px rgba(24, 47, 50, 0.14)',
  },
  components: {
    Layout: {
      bodyBg: VANMINH_COLORS.bgLayout,
      headerBg: VANMINH_COLORS.bgContainer,
      siderBg: VANMINH_COLORS.bgContainer,
      headerHeight: 58,
      headerPadding: '0 24px',
    },
    Menu: {
      itemBg: 'transparent',
      itemColor: VANMINH_COLORS.textPrimary,
      itemHoverBg: VANMINH_COLORS.bgLayout,
      itemHoverColor: VANMINH_COLORS.primary,
      itemSelectedBg: VANMINH_COLORS.primary,
      itemSelectedColor: '#FFFFFF',
      itemBorderRadius: 9,
      itemHeight: 40,
      itemMarginInline: 8,
      groupTitleColor: VANMINH_COLORS.textMuted,
      subMenuItemBg: 'transparent',
    },
    Card: {
      headerBg: VANMINH_COLORS.bgContainer,
      paddingLG: 20,
      padding: 16,
      borderRadiusLG: 14,
      boxShadowTertiary: 'none',
    },
    Table: {
      headerBg: VANMINH_COLORS.bgLayout,
      headerColor: VANMINH_COLORS.textSecondary,
      headerSplitColor: 'transparent',
      rowHoverBg: '#F8FBFA',
      rowSelectedBg: VANMINH_COLORS.primarySoft,
      rowSelectedHoverBg: '#DCF0E7',
      borderColor: VANMINH_COLORS.border,
      cellPaddingBlock: 13,
      cellPaddingInline: 16,
    },
    Button: {
      fontWeight: 600,
      borderRadius: 9,
      primaryShadow: 'none',
      defaultShadow: 'none',
    },
    Input: {
      borderRadius: 9,
      activeBorderColor: VANMINH_COLORS.primary,
      hoverBorderColor: VANMINH_COLORS.primaryHover,
    },
    Select: {
      borderRadius: 9,
    },
    Tabs: {
      inkBarColor: VANMINH_COLORS.primary,
      itemActiveColor: VANMINH_COLORS.primary,
      itemSelectedColor: VANMINH_COLORS.primary,
      itemHoverColor: VANMINH_COLORS.primaryHover,
      horizontalItemPadding: '10px 4px',
    },
    Tag: {
      borderRadiusSM: 6,
    },
    Drawer: {
      paddingLG: VM_SPACING.wide,
    },
  },
};

export interface VanMinhThemeProviderProps {
  children: React.ReactNode;
}

export function VanMinhThemeProvider({ children }: VanMinhThemeProviderProps): React.JSX.Element {
  return (
    <ConfigProvider locale={viVN} theme={vanMinhAntdTheme}>
      <AntdApp>
        {children}
        <Toaster
          position="top-right"
          richColors
          closeButton
          toastOptions={{
            style: {
              fontFamily: "'Inter Variable', 'Inter', 'Be Vietnam Pro', system-ui, sans-serif",
              borderRadius: '10px',
            },
          }}
        />
      </AntdApp>
    </ConfigProvider>
  );
}
