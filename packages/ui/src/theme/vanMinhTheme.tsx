import React from 'react';
import { App as AntdApp, ConfigProvider, type ThemeConfig } from 'antd';
import viVN from 'antd/locale/vi_VN';
import { Toaster, toast as vmToast } from 'sonner';

export { vmToast };

/**
 * Ant Design Proximity Specification (https://ant.design/docs/spec/proximity)
 * Base unit = 8px (y = 8 + 8n):
 * - TIGHT (8px): micro-unit elements (icon + label, title + subtitle)
 * - STANDARD (16px): sibling components, card padding, form fields
 * - WIDE (24px): distinct major sections, page padding, layout blocks
 */
export const VM_SPACING = {
  tight: 8,
  standard: 16,
  wide: 24,
  section: 32,
} as const;

export const VANMINH_COLORS = {
  primary: '#0C7D41',
  primaryHover: '#096635',
  primarySoft: '#EAF7EF',
  primaryBorder: '#BBF7D0',
  brandYellow: '#FFF300',
  bgLayout: '#F6F8FA',
  bgContainer: '#FFFFFF',
  bgSubtle: '#F8FAFC',
  textPrimary: '#172B24',
  textSecondary: '#475569',
  textMuted: '#64748B',
  border: '#E5E7EB',
  borderSubtle: '#F1F5F9',
  success: '#16A34A',
  warning: '#D97706',
  error: '#DC2626',
  info: '#0284C7',
} as const;

export const vanMinhAntdTheme: ThemeConfig = {
  token: {
    colorPrimary: VANMINH_COLORS.primary,
    colorInfo: VANMINH_COLORS.primary,
    colorSuccess: VANMINH_COLORS.success,
    colorWarning: VANMINH_COLORS.warning,
    colorError: VANMINH_COLORS.error,
    colorBgLayout: VANMINH_COLORS.bgLayout,
    colorBgContainer: VANMINH_COLORS.bgContainer,
    colorBorder: VANMINH_COLORS.border,
    colorBorderSecondary: VANMINH_COLORS.borderSubtle,
    colorText: VANMINH_COLORS.textPrimary,
    colorTextSecondary: VANMINH_COLORS.textSecondary,
    colorTextTertiary: VANMINH_COLORS.textMuted,
    // AntD Proximity 8px-grid tokens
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
    borderRadius: 8,
    borderRadiusLG: 12,
    borderRadiusSM: 6,
    controlHeight: 38,
    fontSize: 14,
    fontFamily:
      "'Inter', 'Be Vietnam Pro', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
    boxShadowSecondary: '0 4px 12px rgba(15, 23, 42, 0.06)',
  },
  components: {
    Layout: {
      bodyBg: VANMINH_COLORS.bgLayout,
      headerBg: VANMINH_COLORS.bgContainer,
      siderBg: VANMINH_COLORS.bgContainer,
      headerHeight: 64,
      headerPadding: '0 24px',
    },
    Menu: {
      itemBg: 'transparent',
      itemColor: VANMINH_COLORS.textSecondary,
      itemHoverBg: '#F1F5F9',
      itemHoverColor: VANMINH_COLORS.textPrimary,
      itemSelectedBg: VANMINH_COLORS.primarySoft,
      itemSelectedColor: VANMINH_COLORS.primary,
      itemBorderRadius: 8,
      itemHeight: 40,
      itemMarginInline: 8,
      subMenuItemBg: 'transparent',
    },
    Card: {
      headerBg: VANMINH_COLORS.bgContainer,
      paddingLG: VM_SPACING.wide,
      padding: VM_SPACING.standard,
      borderRadiusLG: 12,
      boxShadowTertiary: '0 1px 2px rgba(15, 23, 42, 0.04)',
    },
    Table: {
      headerBg: VANMINH_COLORS.bgSubtle,
      headerColor: VANMINH_COLORS.textSecondary,
      headerSplitColor: VANMINH_COLORS.borderSubtle,
      rowHoverBg: '#F4FBF7',
      rowSelectedBg: VANMINH_COLORS.primarySoft,
      rowSelectedHoverBg: '#DCFCE7',
      borderColor: VANMINH_COLORS.borderSubtle,
      cellPaddingBlock: 12,
      cellPaddingInline: 16,
    },
    Button: {
      fontWeight: 600,
      primaryShadow: 'none',
      defaultShadow: 'none',
    },
    Tabs: {
      inkBarColor: VANMINH_COLORS.primary,
      itemActiveColor: VANMINH_COLORS.primary,
      itemSelectedColor: VANMINH_COLORS.primary,
      itemHoverColor: VANMINH_COLORS.primaryHover,
      horizontalItemPadding: '12px 4px',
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
              fontFamily:
                "'Inter', 'Be Vietnam Pro', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif",
              borderRadius: '10px',
            },
          }}
        />
      </AntdApp>
    </ConfigProvider>
  );
}
