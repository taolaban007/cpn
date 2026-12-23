import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, Col, Input, Row, Space, Switch, Tabs, Tag, Typography } from 'antd';
import {
  AlertOutlined,
  ArrowLeftOutlined,
  BankOutlined,
  DownloadOutlined,
  SearchOutlined,
  ShopOutlined,
  TeamOutlined,
  UserOutlined,
  WalletOutlined,
} from '@ant-design/icons';
import { VANMINH_COLORS, VmDataTable, VmPageHeader, VmStatCard } from '@vm/ui';

import { useHubsQuery } from '../../../features/masterdata/masterdata.api';
import { useShipmentsQuery } from '../../../features/shipments/shipments.api';
import type { ShipmentListItemDto } from '../../../features/shipments/shipments.types';
import { routePaths } from '../../../navigation/routes';
import { useAuthStore } from '../../../store/authStore';

const { Text } = Typography;
type SettlementLevel = 'agency' | 'staff' | 'customer';

const SHIPPER_DEBT_LIMIT = 15000000;
const HUB_DEBT_LIMIT = 50000000;

function formatCurrency(value: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(value || 0))} ₫`;
}

function getMeta(s: ShipmentListItemDto): Record<string, unknown> {
  return (s.metadata as Record<string, unknown> | null) || {};
}

function resolveCod(s: ShipmentListItemDto): number {
  const m = getMeta(s);
  const v = s.codAmount ?? Number(m.codAmount || 0);
  return Number.isFinite(v) ? v : 0;
}

function resolveFee(s: ShipmentListItemDto): number {
  const m = getMeta(s);
  const v = s.shippingFee ?? Number(m.shippingFee || 0);
  return Number.isFinite(v) ? v : 0;
}

export function DebtAndCashflowReportPage() {
  const accessToken = useAuthStore((s) => s.session?.tokens.accessToken ?? null);
  const [level, setLevel] = useState<SettlementLevel>('agency');
  const [search, setSearch] = useState('');
  const [onlyOverLimit, setOnlyOverLimit] = useState(false);

  const shipmentsQuery = useShipmentsQuery(accessToken, {});
  const hubsQuery = useHubsQuery(accessToken, {});

  const hubNameMap = useMemo(() => {
    const map = new Map<string, string>();
    const rawHubs = Array.isArray(hubsQuery.data)
      ? hubsQuery.data
      : ((hubsQuery.data as { items?: typeof hubsQuery.data } | undefined)?.items || []);
    for (const h of rawHubs) {
      map.set(h.code.toUpperCase(), h.name);
    }
    return map;
  }, [hubsQuery.data]);

  const rows = useMemo(() => {
    const items = Array.isArray(shipmentsQuery.data)
      ? shipmentsQuery.data
      : ((shipmentsQuery.data as { items?: ShipmentListItemDto[] } | undefined)?.items || []);

    const map = new Map<
      string,
      {
        key: string;
        name: string;
        sub: string;
        totalOrders: number;
        deliveredOrders: number;
        codCollected: number;
        codPending: number;
        feeCash: number;
        feeDebt: number;
        limit: number;
      }
    >();

    for (const s of items) {
      if (s.currentStatus === 'CANCELLED') continue;
      const m = getMeta(s);
      const hubCode = String(s.receiverHubCode || s.originHubCode || m.originHubCode || 'VM001').toUpperCase();
      const hubName = hubNameMap.get(hubCode) || hubCode;
      const courierId = String(m.assignedCourierId || 'NV-VM');
      const courierName = String(m.assignedCourierName || 'Bưu tá Văn Minh');
      const customerName = String(s.senderName || m.senderName || 'Khách hàng vãng lai');
      const customerPhone = String(s.senderPhone || m.senderPhone || '—');

      let key = hubCode;
      let name = hubName;
      let sub = hubCode;
      let limit = HUB_DEBT_LIMIT;

      if (level === 'staff') {
        key = `${courierId}_${hubCode}`;
        name = courierName;
        sub = `${courierId} • ${hubName}`;
        limit = SHIPPER_DEBT_LIMIT;
      } else if (level === 'customer') {
        key = `${customerName}_${customerPhone}`;
        name = customerName;
        sub = customerPhone;
        limit = 100000000;
      }

      const row = map.get(key) || {
        key,
        name,
        sub,
        totalOrders: 0,
        deliveredOrders: 0,
        codCollected: 0,
        codPending: 0,
        feeCash: 0,
        feeDebt: 0,
        limit,
      };

      const cod = resolveCod(s);
      const fee = resolveFee(s);
      const pm = String(m.paymentMethod || 'CASH').toUpperCase();

      row.totalOrders += 1;
      if (s.currentStatus === 'DELIVERED') {
        row.deliveredOrders += 1;
        row.codCollected += cod;
      } else {
        row.codPending += cod;
      }
      if (pm === 'MONTHLY_DEBT') row.feeDebt += fee;
      else if (pm === 'CASH') row.feeCash += fee;

      map.set(key, row);
    }

    const kw = search.trim().toLowerCase();
    return Array.from(map.values())
      .filter((r) => {
        if (onlyOverLimit && r.codCollected <= r.limit) return false;
        if (kw && !`${r.name} ${r.sub}`.toLowerCase().includes(kw)) return false;
        return true;
      })
      .sort((a, b) => b.codCollected - a.codCollected);
  }, [shipmentsQuery.data, hubNameMap, level, search, onlyOverLimit]);

  const totals = useMemo(() => {
    return rows.reduce(
      (acc, r) => {
        acc.codCollected += r.codCollected;
        acc.codPending += r.codPending;
        acc.feeCash += r.feeCash;
        acc.feeDebt += r.feeDebt;
        if (r.codCollected > r.limit) acc.overLimitCount += 1;
        return acc;
      },
      { codCollected: 0, codPending: 0, feeCash: 0, feeDebt: 0, overLimitCount: 0 },
    );
  }, [rows]);

  const handleExport = () => {
    const headers = ['Đối tượng', 'Tham chiếu', 'Tổng đơn', 'Đã giao', 'COD chờ nộp', 'COD đang đi giao', 'Cước tiền mặt', 'Cước công nợ'];
    const escape = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csvRows = rows.map((r) => [r.name, r.sub, r.totalOrders, r.deliveredOrders, r.codCollected, r.codPending, r.feeCash, r.feeDebt]);
    const csv = '\uFEFF' + [headers.map(escape).join(','), ...csvRows.map((r) => r.map(escape).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bao-cao-cong-no-nop-tien-${level}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ padding: '24px 24px 36px', background: VANMINH_COLORS.bgLayout, minHeight: '100%' }}>
      <Space orientation="vertical" size={24} style={{ width: '100%' }}>
        <VmPageHeader
          breadcrumb="Tài chính & Đối soát • Bưu Chính Văn Minh"
          title="Báo cáo Công nợ & Nộp tiền COD 6 cấp"
          subtitle="Đối soát dòng tiền COD đã thu chờ nộp, hạn mức công nợ bưu tá/bưu cục và công nợ cước khách hàng hợp đồng."
          extra={
            <>
              <Link to={routePaths.analyticsDashboard}>
                <Button icon={<ArrowLeftOutlined />}>Về Báo cáo Tổng hợp</Button>
              </Link>
              <Button type="primary" icon={<DownloadOutlined />} onClick={handleExport}>
                Xuất Excel Công nợ
              </Button>
            </>
          }
        />

        <Row gutter={[16, 16]}>
          <Col xs={24} sm={12} lg={6}>
            <VmStatCard
              label="COD đã thu chờ nộp"
              value={formatCurrency(totals.codCollected)}
              subtitle="Từ các vận đơn đã giao thành công"
              icon={<WalletOutlined />}
              tone="green"
            />
          </Col>
          <Col xs={24} sm={12} lg={6}>
            <VmStatCard
              label="COD đang luân chuyển"
              value={formatCurrency(totals.codPending)}
              subtitle="Đơn đang giao / trung chuyển"
              icon={<BankOutlined />}
              tone="blue"
            />
          </Col>
          <Col xs={24} sm={12} lg={6}>
            <VmStatCard
              label="Cước công nợ tháng"
              value={formatCurrency(totals.feeDebt)}
              subtitle={`Tiền mặt tại quầy: ${formatCurrency(totals.feeCash)}`}
              icon={<TeamOutlined />}
              tone="amber"
            />
          </Col>
          <Col xs={24} sm={12} lg={6}>
            <VmStatCard
              label="Cảnh báo vượt hạn mức"
              value={totals.overLimitCount}
              subtitle="Cần đối soát & thu nộp ngay"
              icon={<AlertOutlined />}
              tone="red"
            />
          </Col>
        </Row>

        <Card size="small" style={{ borderRadius: 10, borderColor: VANMINH_COLORS.border }}>
          <Tabs
            activeKey={level}
            onChange={(k) => setLevel(k as SettlementLevel)}
            style={{ marginBottom: 12 }}
            items={[
              { key: 'agency', label: <span><ShopOutlined /> Theo Bưu cục (Nộp tiền Bưu cục)</span> },
              { key: 'staff', label: <span><UserOutlined /> Theo Nhân viên / Bưu tá (Hạn mức Shipper)</span> },
              { key: 'customer', label: <span><TeamOutlined /> Theo Khách hàng / Đối soát công nợ</span> },
            ]}
          />
          <Row gutter={[12, 12]} align="middle">
            <Col xs={24} md={14}>
              <Input
                allowClear
                prefix={<SearchOutlined style={{ color: VANMINH_COLORS.textMuted }} />}
                placeholder="Tìm tên bưu cục, nhân viên, khách hàng..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </Col>
            <Col xs={24} md={10}>
              <Space>
                <Switch checked={onlyOverLimit} onChange={setOnlyOverLimit} />
                <Text>Chỉ hiển thị đối tượng vượt hạn mức nộp tiền</Text>
              </Space>
            </Col>
          </Row>
        </Card>

        <VmDataTable
          title="Bảng Đối soát Công nợ & Nộp tiền COD"
          totalBadge={rows.length}
          dataSource={rows}
          onExportCsv={handleExport}
          columns={[
            {
              title: 'Đối tượng đối soát',
              dataIndex: 'name',
              render: (_, r) => (
                <div>
                  <strong>{r.name}</strong>
                  <div><Text type="secondary" style={{ fontSize: 12 }}>{r.sub}</Text></div>
                </div>
              ),
            },
            { title: 'Tổng đơn', dataIndex: 'totalOrders', align: 'right', sorter: (a, b) => a.totalOrders - b.totalOrders },
            { title: 'Đã giao', dataIndex: 'deliveredOrders', align: 'right', sorter: (a, b) => a.deliveredOrders - b.deliveredOrders },
            {
              title: 'COD đã thu chờ nộp',
              dataIndex: 'codCollected',
              align: 'right',
              sorter: (a, b) => a.codCollected - b.codCollected,
              render: (v: number) => <strong>{formatCurrency(v)}</strong>,
            },
            { title: 'COD đang đi giao', dataIndex: 'codPending', align: 'right', render: (v: number) => formatCurrency(v) },
            { title: 'Cước tiền mặt', dataIndex: 'feeCash', align: 'right', render: (v: number) => formatCurrency(v) },
            { title: 'Cước công nợ', dataIndex: 'feeDebt', align: 'right', render: (v: number) => formatCurrency(v) },
            {
              title: 'Kiểm soát hạn mức',
              render: (_, r) =>
                r.codCollected > r.limit ? (
                  <Tag color="red">Vượt hạn mức ({formatCurrency(r.limit)})</Tag>
                ) : (
                  <Tag color="green">An toàn</Tag>
                ),
            },
          ]}
        />
      </Space>
    </div>
  );
}
