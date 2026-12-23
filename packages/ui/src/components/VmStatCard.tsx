import React from 'react';
import { Card, Tag } from 'antd';
import { VANMINH_COLORS, VM_SPACING } from '../theme/vanMinhTheme';

export type VmStatTone = 'green' | 'blue' | 'amber' | 'red' | 'neutral';

const TONE_MAP: Record<VmStatTone, { bg: string; color: string; tagColor: string }> = {
  green: { bg: '#EAF7EF', color: '#0C7D41', tagColor: 'green' },
  blue: { bg: '#EFF6FF', color: '#0284C7', tagColor: 'blue' },
  amber: { bg: '#FFFBEB', color: '#B45309', tagColor: 'orange' },
  red: { bg: '#FEF2F2', color: '#DC2626', tagColor: 'red' },
  neutral: { bg: '#F1F5F9', color: '#475569', tagColor: 'default' },
};

export interface VmStatCardProps {
  label: string;
  value: string | number;
  subtitle?: React.ReactNode;
  trendLabel?: string;
  icon?: React.ReactNode;
  tone?: VmStatTone;
  onClick?: () => void;
  active?: boolean;
}

export function VmStatCard({
  label,
  value,
  subtitle,
  trendLabel,
  icon,
  tone = 'green',
  onClick,
  active = false,
}: VmStatCardProps): React.JSX.Element {
  const palette = TONE_MAP[tone];
  return (
    <Card
      hoverable={Boolean(onClick)}
      onClick={onClick}
      styles={{ body: { padding: VM_SPACING.standard } }}
      style={{
        borderRadius: 12,
        borderColor: active ? VANMINH_COLORS.primary : VANMINH_COLORS.border,
        background: active ? '#F7FCF9' : VANMINH_COLORS.bgContainer,
        height: '100%',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: VM_SPACING.tight }}>
        <span style={{ fontSize: 13, fontWeight: 500, color: VANMINH_COLORS.textMuted }}>
          {label}
        </span>
        {icon && (
          <span
            style={{
              width: 34,
              height: 34,
              borderRadius: 8,
              background: palette.bg,
              color: palette.color,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 16,
              flexShrink: 0,
            }}
          >
            {icon}
          </span>
        )}
      </div>

      <div
        style={{
          marginTop: VM_SPACING.tight,
          display: 'flex',
          alignItems: 'baseline',
          justifyContent: 'space-between',
          gap: VM_SPACING.tight,
          flexWrap: 'wrap',
        }}
      >
        <span
          style={{
            fontSize: 24,
            fontWeight: 700,
            lineHeight: 1.25,
            color: VANMINH_COLORS.textPrimary,
            fontVariantNumeric: 'tabular-nums',
            letterSpacing: '-0.02em',
          }}
        >
          {value}
        </span>
        {trendLabel && (
          <Tag color={palette.tagColor} style={{ margin: 0, fontWeight: 600, fontSize: 11.5 }}>
            {trendLabel}
          </Tag>
        )}
      </div>

      {subtitle && (
        <div style={{ marginTop: VM_SPACING.tight, fontSize: 12.5, color: VANMINH_COLORS.textMuted }}>
          {subtitle}
        </div>
      )}
    </Card>
  );
}
