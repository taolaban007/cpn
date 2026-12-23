import React, { useState } from 'react';
import { Button, Card, Segmented, Space, Table, Tag, Tooltip, type TableProps } from 'antd';
import { DownloadOutlined } from '@ant-design/icons';
import { VANMINH_COLORS } from '../theme/vanMinhTheme';

export interface VmDataTableProps<T extends object> extends Omit<TableProps<T>, 'title'> {
  title?: string;
  subtitle?: string;
  totalBadge?: number;
  toolbarExtra?: React.ReactNode;
  onExportCsv?: () => void;
  exportLabel?: string;
  defaultDensity?: 'middle' | 'small';
}

export function VmDataTable<T extends object>({
  title,
  subtitle,
  totalBadge,
  toolbarExtra,
  onExportCsv,
  exportLabel = 'Xuất Excel',
  defaultDensity = 'middle',
  pagination,
  ...tableProps
}: VmDataTableProps<T>): React.JSX.Element {
  const [density, setDensity] = useState<'middle' | 'small'>(defaultDensity);

  return (
    <Card
      styles={{ body: { padding: 0 } }}
      style={{
        borderRadius: 10,
        borderColor: VANMINH_COLORS.border,
        overflow: 'hidden',
      }}
    >
      {(title || toolbarExtra || onExportCsv) && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
            padding: '14px 18px',
            borderBottom: `1px solid ${VANMINH_COLORS.borderSubtle}`,
            background: VANMINH_COLORS.bgContainer,
          }}
        >
          <div>
            {title && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 15.5, fontWeight: 600, color: VANMINH_COLORS.textPrimary }}>
                  {title}
                </span>
                {typeof totalBadge === 'number' && (
                  <Tag color="green" style={{ margin: 0, fontWeight: 600 }}>
                    {totalBadge.toLocaleString('vi-VN')}
                  </Tag>
                )}
              </div>
            )}
            {subtitle && (
              <div style={{ marginTop: 2, fontSize: 12.5, color: VANMINH_COLORS.textMuted }}>
                {subtitle}
              </div>
            )}
          </div>
          <Space size={8} wrap>
            {toolbarExtra}
            <Tooltip title="Mật độ hiển thị bảng">
              <Segmented
                size="small"
                value={density}
                onChange={(val) => setDensity(val as 'middle' | 'small')}
                options={[
                  { label: 'Thoáng', value: 'middle' },
                  { label: 'Gọn', value: 'small' },
                ]}
              />
            </Tooltip>
            {onExportCsv && (
              <Button icon={<DownloadOutlined />} onClick={onExportCsv}>
                {exportLabel}
              </Button>
            )}
          </Space>
        </div>
      )}
      <Table<T>
        size={density}
        scroll={{ x: 'max-content' }}
        pagination={
          pagination === false
            ? false
            : {
                defaultPageSize: 10,
                showSizeChanger: true,
                pageSizeOptions: ['10', '20', '50', '100'],
                showTotal: (total, range) => `Hiển thị ${range[0]}–${range[1]} / ${total} bản ghi`,
                style: { padding: '0 16px' },
                ...(typeof pagination === 'object' ? pagination : {}),
              }
        }
        {...tableProps}
      />
    </Card>
  );
}
