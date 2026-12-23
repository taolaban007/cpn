import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, Col, Input, Row, Segmented, Select, Space, Tag, Typography } from 'antd';
import {
  AlertOutlined,
  BankOutlined,
  DownloadOutlined,
  SearchOutlined,
  WalletOutlined,
} from '@ant-design/icons';
import { VANMINH_COLORS, VmDataTable, VmPageHeader, VmStatCard } from '@vm/ui';

import { useHubsQuery } from '../../../features/masterdata/masterdata.api';
import { useShipmentsQuery } from '../../../features/shipments/shipments.api';
import type { ShipmentListItemDto } from '../../../features/shipments/shipments.types';
import { routePaths } from '../../../navigation/routes';
import { useAuthStore } from '../../../store/authStore';

const { Text } = Typography;

function formatCurrency(value: number | null | undefined): string {
  return `${new Intl.NumberFormat('vi-VN').format(Math.max(0, Math.round(value ?? 0)))} ₫`;
}

function normalizeCode(value: string | null | undefined): string {
  return (value ?? '').trim().toUpperCase();
}

function resolveHub(s: ShipmentListItemDto): string {
  return (
    normalizeCode(s.currentLocation) ||
    normalizeCode(s.receiverHubCode) ||
    normalizeCode(s.originHubCode) ||
    'CHUA_XAC_DINH'
  );
}

export function FinanceSettlementGroupPage(): React.JSX.Element {
  const accessToken = useAuthStore((s) => s.session?.tokens.accessToken ?? null);
  const [groupBy, setGroupBy] = useState<'HUB' | 'CUSTOMER'>('HUB');
  const [hubFilter, setHubFilter] = useState('ALL');
  const [keyword, setKeyword] = useState('');

  const shipmentsQuery = useShipmentsQuery(accessToken, {});
  const hubsQuery = useHubsQuery(accessToken, {});

  const hubNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const h of hubsQuery.data ?? []) {
      map.set(normalizeCode(h.code), h.name);
    }
    return map;
  }, [hubsQuery.data]);

  const rows = useMemo(() => {
    const items = shipmentsQuery.data ?? [];
    const map = new Map<
      string,
      { key: string; label: string; sub: string; count: number; delivered: number; codTotal: number; codCollected: number; feeTotal: number }
    >();

    for (const s of items) {
      if (s.currentStatus === 'CANCELLED') continue;
      const hubCode = resolveHub(s);
      if (hubFilter !== 'ALL' && hubCode !== hubFilter) continue;

      const customer = s.senderName?.trim() || s.platform?.trim() || 'Khách hàng vãng lai';
      const key = groupBy === 'HUB' ? hubCode : customer;
      const label = groupBy === 'HUB' ? hubNameMap.get(hubCode) || hubCode : customer;
      const sub = groupBy === 'HUB' ? hubCode : s.senderPhone || '—';

      const row = map.get(key) || { key, label, sub, count: 0, delivered: 0, codTotal: 0, codCollected: 0, feeTotal: 0 };
      const meta = (s.metadata as Record<string, unknown> | null) || {};
      const cod = s.codAmount ?? Number(meta.codAmount || 0);
      const fee = s.shippingFee ?? Number(meta.shippingFee || 0);

      row.count += 1;
      row.codTotal += Number.isFinite(cod) ? cod : 0;
      row.feeTotal += Number.isFinite(fee) ? fee : 0;
      if (s.currentStatus === 'DELIVERED') {
        row.delivered += 1;
        row.codCollected += Number.isFinite(cod) ? cod : 0;
      }
      map.set(key, row);
    }

    const kw = keyword.trim().toLowerCase();
    return Array.from(map.values())
      .filter((r) => !kw || `${r.label} ${r.sub}`.toLowerCase().includes(kw))
      .sort((a, b) => b.codTotal - a.codTotal);
  }, [shipmentsQuery.data, hubNameMap, groupBy, hubFilter, keyword]);

  const summary = useMemo(
    () =>
      rows.reduce(
        (acc, r) => {
          acc.codTotal += r.codTotal;
          acc.codCollected += r.codCollected;
          acc.feeTotal += r.feeTotal;
          acc.count += r.count;
          return acc;
        },
        { codTotal: 0, codCollected: 0, feeTotal: 0, count: 0 },
      ),
    [rows],
  );

  const handleExport = () => {
    const headers = ['Đối tượng', 'Mã/SĐT', 'Tổng đơn', 'Đã giao', 'Tổng COD', 'COD đã thu', 'Tổng cước'];
    const escape = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv =
      '\uFEFF' +
      [
        headers.map(escape).join(','),
        ...rows.map((r) => [r.label, r.sub, r.count, r.delivered, r.codTotal, r.codCollected, r.feeTotal].map(escape).join(',')),
      ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `quyet-toan-doi-soat-${groupBy.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ padding: '24px 24px 36px', background: VANMINH_COLORS.bgLayout, minHeight: '100%' }}>
      <Space orientation="vertical" size={24} style={{ width: '100%' }}>
        <VmPageHeader
          breadcrumb="Tài chính & Đối soát • Bưu Chính Văn Minh"
          title="Quyết toán COD & Đối soát Tài chính"
          subtitle="Tổng hợp bảng kê đối soát thu hộ COD và cước vận chuyển theo từng Bưu cục hoặc Khách hàng."
          extra={
            <>
              <Link to={routePaths.comingSoonDebtReport}>
                <Button icon={<BankOutlined />}>Báo cáo Công nợ 6 cấp</Button>
              </Link>
              <Button type="primary" icon={<DownloadOutlined />} onClick={handleExport}>
                Xuất Excel Bảng kê
              </Button>
            </>
          }
        />

        <Row gutter={[16, 16]}>
          <Col xs={24} sm={8}>
            <VmStatCard label="Tổng tiền thu hộ COD" value={formatCurrency(summary.codTotal)} subtitle={`Trên ${summary.count} vận đơn`} icon={<WalletOutlined />} tone="blue" />
          </Col>
          <Col xs={24} sm={8}>
            <VmStatCard label="COD đã thu (Chờ quyết toán)" value={formatCurrency(summary.codCollected)} subtitle="Từ đơn đã giao thành công" icon={<BankOutlined />} tone="green" />
          </Col>
          <Col xs={24} sm={8}>
            <VmStatCard label="Tổng cước vận chuyển" value={formatCurrency(summary.feeTotal)} subtitle="Cước chính & phụ phí" icon={<AlertOutlined />} tone="amber" />
          </Col>
        </Row>

        <Card size="small" style={{ borderRadius: 10, borderColor: VANMINH_COLORS.border }}>
          <Row gutter={[12, 12]} align="middle">
            <Col xs={24} md={8}>
              <Input
                allowClear
                prefix={<SearchOutlined style={{ color: VANMINH_COLORS.textMuted }} />}
                placeholder="Tìm tên bưu cục hoặc khách hàng..."
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
              />
            </Col>
            <Col xs={12} md={8}>
              <Select
                showSearch
                optionFilterProp="label"
                style={{ width: '100%' }}
                value={hubFilter}
                onChange={setHubFilter}
                options={[
                  { label: 'Tất cả Bưu cục', value: 'ALL' },
                  ...(hubsQuery.data ?? []).filter((h) => h.level === 3).map((h) => ({ label: `${h.code} — ${h.name}`, value: h.code })),
                ]}
              />
            </Col>
            <Col xs={12} md={8}>
              <Segmented
                value={groupBy}
                onChange={(v) => setGroupBy(v as 'HUB' | 'CUSTOMER')}
                options={[
                  { label: 'Nhóm theo Bưu cục', value: 'HUB' },
                  { label: 'Nhóm theo Khách hàng', value: 'CUSTOMER' },
                ]}
              />
            </Col>
          </Row>
        </Card>

        <VmDataTable
          title={`Bảng kê Đối soát theo ${groupBy === 'HUB' ? 'Bưu cục' : 'Khách hàng'}`}
          totalBadge={rows.length}
          dataSource={rows}
          onExportCsv={handleExport}
          columns={[
            {
              title: groupBy === 'HUB' ? 'Bưu cục' : 'Khách hàng',
              render: (_, r) => (
                <div>
                  <strong>{r.label}</strong>
                  <div><Text type="secondary" style={{ fontSize: 12 }}>{r.sub}</Text></div>
                </div>
              ),
            },
            { title: 'Tổng đơn', dataIndex: 'count', align: 'right', sorter: (a, b) => a.count - b.count },
            { title: 'Đã giao', dataIndex: 'delivered', align: 'right', render: (v: number) => <Tag color="green">{v}</Tag> },
            { title: 'Tổng COD', dataIndex: 'codTotal', align: 'right', sorter: (a, b) => a.codTotal - b.codTotal, render: (v: number) => formatCurrency(v) },
            { title: 'COD đã thu', dataIndex: 'codCollected', align: 'right', render: (v: number) => <strong>{formatCurrency(v)}</strong> },
            { title: 'Tổng cước', dataIndex: 'feeTotal', align: 'right', render: (v: number) => formatCurrency(v) },
          ]}
        />
      </Space>
    </div>
  );
}
