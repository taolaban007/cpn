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

export function VmPageHeader({
  breadcrumb,
  title,
  subtitle,
  extra,
  badge,
}: VmPageHeaderProps): React.JSX.Element {
  const breadcrumbItems = breadcrumb
    ? breadcrumb.split('•').map((part) => ({ title: part.trim() }))
    : [];

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: VM_SPACING.standard,
        flexWrap: 'wrap',
        background: VANMINH_COLORS.bgContainer,
        border: `1px solid ${VANMINH_COLORS.border}`,
        borderLeft: `4px solid ${VANMINH_COLORS.primary}`,
        borderRadius: 12,
        padding: `${VM_SPACING.standard}px ${VM_SPACING.wide}px`,
      }}
    >
      <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: VM_SPACING.tight / 2 }}>
        {breadcrumbItems.length > 0 && (
          <div style={{ display: 'flex', alignItems: 'center', gap: VM_SPACING.tight }}>
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: 2,
                background: VANMINH_COLORS.brandYellow,
                border: `1px solid ${VANMINH_COLORS.primary}`,
                display: 'inline-block',
                flexShrink: 0,
              }}
            />
            <Breadcrumb
              items={breadcrumbItems}
              style={{ fontSize: 12, fontWeight: 500 }}
            />
          </div>
        )}
        <div style={{ display: 'flex', alignItems: 'center', gap: VM_SPACING.tight, flexWrap: 'wrap' }}>
          <Title
            level={4}
            style={{
              margin: 0,
              fontSize: 22,
              fontWeight: 700,
              color: VANMINH_COLORS.textPrimary,
              letterSpacing: '-0.015em',
              lineHeight: 1.3,
            }}
          >
            {title}
          </Title>
          {badge}
        </div>
        {subtitle && (
          <Text
            style={{
              fontSize: 13.5,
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
