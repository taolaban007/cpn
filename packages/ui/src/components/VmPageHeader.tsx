import React from 'react';
import { Breadcrumb, Space, Typography } from 'antd';
import { VANMINH_COLORS, VM_SPACING } from '../theme/vanMinhTheme';

const { Title, Text } = Typography;

export interface VmPageHeaderProps {
  breadcrumb?: string;
  title: string;
  subtitle?: string;
  extra?: React.ReactNode;
  badge?: React.ReactNode;
}

/**
 * Smartpost Văn Minh airy Page Header (sits directly on #F4F7F6 ground, no boxed card wrapper)
 */
export function VmPageHeader({
  breadcrumb,
  title,
  subtitle,
  extra,
  badge,
}: VmPageHeaderProps): React.JSX.Element {
  const breadcrumbItems = breadcrumb
    ? breadcrumb.split('•').map((part, idx) => ({
        title: (
          <span
            style={{
              color: idx === 0 ? VANMINH_COLORS.primary : VANMINH_COLORS.textSecondary,
              fontWeight: idx === 0 ? 600 : 500,
            }}
          >
            {part.trim()}
          </span>
        ),
      }))
    : [];

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'flex-end',
        justifyContent: 'space-between',
        gap: VM_SPACING.standard,
        flexWrap: 'wrap',
        padding: '2px 0 4px',
      }}
    >
      <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: 4 }}>
        {breadcrumbItems.length > 0 && (
          <Breadcrumb
            separator="›"
            items={breadcrumbItems}
            style={{ fontSize: 13 }}
          />
        )}
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <Title
            level={3}
            style={{
              margin: 0,
              fontSize: 25,
              fontWeight: 700,
              color: VANMINH_COLORS.textPrimary,
              letterSpacing: '-0.02em',
              lineHeight: 1.25,
            }}
          >
            {title}
          </Title>
          {badge}
        </div>
        {subtitle && (
          <Text
            style={{
              fontSize: 14,
              color: VANMINH_COLORS.textMuted,
              lineHeight: 1.45,
            }}
          >
            {subtitle}
          </Text>
        )}
      </div>
      {extra && (
        <Space size={VM_SPACING.tight} wrap>
          {extra}
        </Space>
      )}
    </div>
  );
}
