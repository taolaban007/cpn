import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Alert,
  Button,
  Card,
  Col,
  Descriptions,
  Drawer,
  Input,
  Row,
  Select,
  Space,
  Tabs,
  Tag,
  Typography,
} from 'antd';
import type { ColumnsType } from 'antd/es/table';
import {
  AlertOutlined,
  ArrowRightOutlined,
  BankOutlined,
  ClockCircleOutlined,
  DollarOutlined,
  DownloadOutlined,
  InboxOutlined,
  ReloadOutlined,
  RiseOutlined,
  SearchOutlined,
  ShopOutlined,
  WalletOutlined,
} from '@ant-design/icons';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { VANMINH_COLORS, VmDataTable, VmPageHeader, VmStatCard, vmToast } from '@vm/ui';

import { useHubsQuery } from '../../../features/masterdata/masterdata.api';
import { useNdrCasesQuery } from '../../../features/ndr/ndr.api';
import { useShipmentsQuery } from '../../../features/shipments/shipments.api';
import type { ShipmentListItemDto } from '../../../features/shipments/shipments.types';
import { useTasksQuery } from '../../../features/tasks/tasks.api';
import { routePaths } from '../../../navigation/routes';
import { useAuthStore } from '../../../store/authStore';
import { formatShipmentStatusLabel } from '../../../utils/logisticsLabels';
import { CopyableShipmentCode } from '../../shared/CopyableShipmentCode';

const { Text } = Typography;

type DateRangeKey = '7d' | '14d' | '30d' | 'all';

const SERVICE_LABELS: Record<string, string> = {
  STANDARD: 'Chuyển phát tiêu chuẩn',
  EXPRESS: 'Hỏa tốc Văn Minh',
  SAVING: 'Chuyển phát tiết kiệm',
  BULK: 'Hàng lô / Tải nhanh',
  COD_PRIORITY: 'Thu hộ COD ưu tiên',
  FAST: 'Chuyển phát nhanh',
};

const PAYMENT_LABELS: Record<string, string> = {
  CASH: 'Tiền mặt tại quầy',
  VIETQR: 'VietQR / QR Code',
  BANK_TRANSFER: 'Chuyển khoản',
  MONTHLY_DEBT: 'Công nợ tháng',
};

const CHART_COLORS = ['#0C7D41', '#16A34A', '#0284C7', '#D97706', '#6D28D9', '#DC2626'];
const DELIVERED_STATUSES = new Set(['DELIVERED']);
const INCIDENT_STATUSES = new Set(['NDR_CREATED', 'DELIVERY_FAILED', 'EXCEPTION', 'RETURN_STARTED']);
const INVENTORY_STATUSES = new Set(['CREATED', 'PICKUP_COMPLETED', 'SCAN_INBOUND', 'IN_TRANSIT', 'TASK_ASSIGNED']);
const SHIPPER_DEBT_LIMIT = 15000000;

interface HubMatrixRow {
  key: string;
  hubCode: string;
  hubName: string;
  district: string;
  total: number;
  delivered: number;
  inProgress: number;
  inventory: number;
  overdue48: number;
  incidents: number;
  zeroFee: number;
  revenue: number;
  codTotal: number;
  codCollected: number;
  deliveryRate: number;
}

function formatCurrency(value: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(Math.round(value || 0))} ₫`;
}

function formatShortNumber(value: number): string {
  if (value >= 1000000) return `${(value / 1000000).toFixed(1)}M`;
  if (value >= 1000) return `${Math.round(value / 1000)}k`;
  return String(value);
}

function getMeta(shipment: ShipmentListItemDto): Record<string, unknown> {
  return (shipment.metadata as Record<string, unknown> | null) || {};
}

function resolveHubCode(shipment: ShipmentListItemDto): string {
  const meta = getMeta(shipment);
  return String(
    shipment.originHubCode ||
      meta.originHubCode ||
      shipment.senderHubCode ||
      shipment.currentLocation ||
      shipment.receiverHubCode ||
      'CHUA_GAN_HUB',
  )
    .trim()
    .toUpperCase();
}

function resolveHoldingHubCode(shipment: ShipmentListItemDto): string {
  const meta = getMeta(shipment);
  return String(
    shipment.currentLocation ||
      meta.currentLocation ||
      shipment.receiverHubCode ||
      shipment.originHubCode ||
      'CHUA_XAC_DINH',
  )
    .trim()
    .toUpperCase();
}

function resolveFee(shipment: ShipmentListItemDto): number {
  const meta = getMeta(shipment);
  const fee =
    shipment.shippingFee ??
    (typeof meta.shippingFee === 'number' ? meta.shippingFee : Number(meta.shippingFee || 0));
  return Number.isFinite(fee) ? fee : 0;
}

function resolveCod(shipment: ShipmentListItemDto): number {
  const meta = getMeta(shipment);
  const cod =
    shipment.codAmount ??
    (typeof meta.codAmount === 'number' ? meta.codAmount : Number(meta.codAmount || 0));
  return Number.isFinite(cod) ? cod : 0;
}

function resolveService(shipment: ShipmentListItemDto): string {
  const meta = getMeta(shipment);
  return String(shipment.serviceType || meta.serviceType || 'STANDARD').toUpperCase();
}

function resolvePaymentMethod(shipment: ShipmentListItemDto): string {
  const meta = getMeta(shipment);
  return String(meta.paymentMethod || 'CASH').toUpperCase();
}

function resolveAgeHours(iso: string): number {
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return 0;
  return Math.max(0, Math.floor((Date.now() - ts) / 3600000));
}

function exportCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const escape = (cell: string | number) => `"${String(cell ?? '').replace(/"/g, '""')}"`;
  const csv =
    '\uFEFF' +
    [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function AnalyticsDashboardPage() {
  const accessToken = useAuthStore((s) => s.session?.tokens.accessToken ?? null);
  const [activeTab, setActiveTab] = useState<string>('overview');
  const [dateRange, setDateRange] = useState<DateRangeKey>('30d');
  const [selectedHub, setSelectedHub] = useState<string>('ALL');
  const [selectedService, setSelectedService] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [drawerHubCode, setDrawerHubCode] = useState<string | null>(null);

  const shipmentsQuery = useShipmentsQuery(accessToken, {});
  const hubsQuery = useHubsQuery(accessToken, {});
  const ndrQuery = useNdrCasesQuery(accessToken, {});
  const tasksQuery = useTasksQuery(accessToken, {});

  const rawHubs = useMemo(() => {
    const d = hubsQuery.data;
    return Array.isArray(d) ? d : ((d as { items?: typeof d } | undefined)?.items || []);
  }, [hubsQuery.data]);

  const hubNameMap = useMemo(() => {
    const map = new Map<string, { name: string; district: string; phone: string; addressLine: string }>();
    for (const h of rawHubs) {
      let parsed: Record<string, string> = {};
      try {
        parsed = JSON.parse(h.address || '{}');
      } catch {
        parsed = {};
      }
      map.set(h.code.toUpperCase(), {
        name: h.name,
        district: h.district || parsed.province || '',
        phone: parsed.phone || '1900 6762',
        addressLine: parsed.addressLine || h.address || '',
      });
    }
    return map;
  }, [rawHubs]);

  const vmHubOptions = useMemo(() => {
    return rawHubs.filter((h) => h.level === 3).sort((a, b) => a.code.localeCompare(b.code));
  }, [rawHubs]);

  const filteredShipments = useMemo(() => {
    const d = shipmentsQuery.data;
    const all = Array.isArray(d) ? d : ((d as { items?: ShipmentListItemDto[] } | undefined)?.items || []);
    const cutoffMs =
      dateRange === '7d'
        ? Date.now() - 7 * 86400000
        : dateRange === '14d'
          ? Date.now() - 14 * 86400000
          : dateRange === '30d'
            ? Date.now() - 30 * 86400000
            : 0;
    const kw = searchTerm.trim().toLowerCase();

    return all.filter((s) => {
      if (cutoffMs > 0) {
        const ts = new Date(s.createdAt).getTime();
        if (!Number.isNaN(ts) && ts < cutoffMs) return false;
      }
      const origin = resolveHubCode(s);
      const holding = resolveHoldingHubCode(s);
      if (selectedHub !== 'ALL' && origin !== selectedHub && holding !== selectedHub) return false;
      if (selectedService !== 'ALL' && resolveService(s) !== selectedService) return false;
      if (kw) {
        const hubInfo = hubNameMap.get(origin);
        const hay = `${s.shipmentCode} ${origin} ${holding} ${hubInfo?.name || ''} ${s.senderName || ''} ${s.receiverName || ''}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [shipmentsQuery.data, dateRange, selectedHub, selectedService, searchTerm, hubNameMap]);

  const summary = useMemo(() => {
    let totalRevenue = 0;
    let totalCod = 0;
    let collectedCod = 0;
    let pendingCod = 0;
    let deliveredCount = 0;
    let inventoryCount = 0;
    let overdueInventoryCount = 0;
    let incidentCount = 0;
    let zeroFeeCount = 0;
    let cashRevenue = 0;
    let digitalRevenue = 0;

    for (const s of filteredShipments) {
      const fee = resolveFee(s);
      const cod = resolveCod(s);
      const pm = resolvePaymentMethod(s);
      totalRevenue += fee;
      totalCod += cod;

      if (pm === 'CASH') cashRevenue += fee;
      else digitalRevenue += fee;

      if (fee === 0 && s.currentStatus !== 'CANCELLED') zeroFeeCount += 1;
      if (DELIVERED_STATUSES.has(s.currentStatus)) {
        deliveredCount += 1;
        collectedCod += cod;
      } else if (s.currentStatus !== 'CANCELLED') {
        pendingCod += cod;
      }
      if (INCIDENT_STATUSES.has(s.currentStatus)) incidentCount += 1;
      if (INVENTORY_STATUSES.has(s.currentStatus)) {
        inventoryCount += 1;
        if (resolveAgeHours(s.createdAt) >= 48) overdueInventoryCount += 1;
      }
    }

    const total = filteredShipments.length;
    const deliveryRate = total > 0 ? Number(((deliveredCount / total) * 100).toFixed(1)) : 0;
    return {
      total,
      totalRevenue,
      cashRevenue,
      digitalRevenue,
      totalCod,
      collectedCod,
      pendingCod,
      deliveredCount,
      deliveryRate,
      inventoryCount,
      overdueInventoryCount,
      incidentCount,
      zeroFeeCount,
    };
  }, [filteredShipments]);

  const dailySeries = useMemo(() => {
    const map = new Map<string, { date: string; orders: number; delivered: number; revenue: number }>();
    for (const s of filteredShipments) {
      const d = new Date(s.createdAt);
      if (Number.isNaN(d.getTime())) continue;
      const key = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
      const row = map.get(key) || { date: key, orders: 0, delivered: 0, revenue: 0 };
      row.orders += 1;
      if (DELIVERED_STATUSES.has(s.currentStatus)) row.delivered += 1;
      row.revenue += resolveFee(s);
      map.set(key, row);
    }
    return Array.from(map.values()).slice(-12);
  }, [filteredShipments]);

  const serviceBreakdown = useMemo(() => {
    const map = new Map<string, { code: string; name: string; count: number; revenue: number }>();
    for (const s of filteredShipments) {
      const code = resolveService(s);
      const cur = map.get(code) || { code, name: SERVICE_LABELS[code] || code, count: 0, revenue: 0 };
      cur.count += 1;
      cur.revenue += resolveFee(s);
      map.set(code, cur);
    }
    return Array.from(map.values()).sort((a, b) => b.count - a.count);
  }, [filteredShipments]);

  const hubMatrix: HubMatrixRow[] = useMemo(() => {
    const map = new Map<string, Omit<HubMatrixRow, 'deliveryRate'>>();
    for (const s of filteredShipments) {
      const hubCode = resolveHubCode(s);
      const info = hubNameMap.get(hubCode);
      const row = map.get(hubCode) || {
        key: hubCode,
        hubCode,
        hubName: info?.name || hubCode,
        district: info?.district || 'Hệ thống Văn Minh',
        total: 0,
        delivered: 0,
        inProgress: 0,
        inventory: 0,
        overdue48: 0,
        incidents: 0,
        zeroFee: 0,
        revenue: 0,
        codTotal: 0,
        codCollected: 0,
      };
      row.total += 1;
      const fee = resolveFee(s);
      const cod = resolveCod(s);
      row.revenue += fee;
      row.codTotal += cod;
      if (fee === 0 && s.currentStatus !== 'CANCELLED') row.zeroFee += 1;
      if (DELIVERED_STATUSES.has(s.currentStatus)) {
        row.delivered += 1;
        row.codCollected += cod;
      } else if (INCIDENT_STATUSES.has(s.currentStatus)) {
        row.incidents += 1;
      } else {
        row.inProgress += 1;
      }
      if (INVENTORY_STATUSES.has(s.currentStatus)) {
        row.inventory += 1;
        if (resolveAgeHours(s.createdAt) >= 48) row.overdue48 += 1;
      }
      map.set(hubCode, row);
    }

    return Array.from(map.values())
      .map((r) => ({ ...r, deliveryRate: r.total > 0 ? Math.round((r.delivered / r.total) * 100) : 0 }))
      .sort((a, b) => b.total - a.total);
  }, [filteredShipments, hubNameMap]);

  const paymentMethodRows = useMemo(() => {
    const map = new Map<string, { key: string; label: string; count: number; fee: number; cod: number }>();
    for (const s of filteredShipments) {
      const method = resolvePaymentMethod(s);
      const row = map.get(method) || { key: method, label: PAYMENT_LABELS[method] || method, count: 0, fee: 0, cod: 0 };
      row.count += 1;
      row.fee += resolveFee(s);
      row.cod += resolveCod(s);
      map.set(method, row);
    }
    return Array.from(map.values()).sort((a, b) => b.fee - a.fee);
  }, [filteredShipments]);

  const courierCodRows = useMemo(() => {
    const map = new Map<string, { key: string; courierName: string; hubName: string; deliveredCount: number; codHolding: number }>();
    for (const s of filteredShipments) {
      if (!DELIVERED_STATUSES.has(s.currentStatus)) continue;
      const meta = getMeta(s);
      const courierName = String(meta.assignedCourierName || 'Bưu tá Văn Minh');
      const hubCode = resolveHoldingHubCode(s);
      const hubName = hubNameMap.get(hubCode)?.name || hubCode;
      const key = `${courierName}__${hubCode}`;
      const row = map.get(key) || { key, courierName, hubName, deliveredCount: 0, codHolding: 0 };
      row.deliveredCount += 1;
      row.codHolding += resolveCod(s);
      map.set(key, row);
    }
    return Array.from(map.values()).sort((a, b) => b.codHolding - a.codHolding);
  }, [filteredShipments, hubNameMap]);

  const incidentShipments = useMemo(() => {
    return filteredShipments
      .filter((s) => INCIDENT_STATUSES.has(s.currentStatus) || (resolveFee(s) === 0 && s.currentStatus !== 'CANCELLED'))
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }, [filteredShipments]);

  const inventoryItems = useMemo(() => {
    return filteredShipments
      .filter((s) => INVENTORY_STATUSES.has(s.currentStatus))
      .map((s) => ({
        key: s.id,
        shipment: s,
        ageHours: resolveAgeHours(s.createdAt),
        holdingHub: resolveHoldingHubCode(s),
      }))
      .sort((a, b) => b.ageHours - a.ageHours);
  }, [filteredShipments]);

  const drawerData = useMemo(() => {
    if (!drawerHubCode) return null;
    const info = hubNameMap.get(drawerHubCode);
    const items = filteredShipments.filter(
      (s) => resolveHubCode(s) === drawerHubCode || resolveHoldingHubCode(s) === drawerHubCode,
    );
    return {
      hubCode: drawerHubCode,
      hubName: info?.name || drawerHubCode,
      district: info?.district || '',
      phone: info?.phone || '1900 6762',
      addressLine: info?.addressLine || '',
      items,
      incidents: items.filter((s) => INCIDENT_STATUSES.has(s.currentStatus)),
      inventory: items.filter((s) => INVENTORY_STATUSES.has(s.currentStatus)),
    };
  }, [drawerHubCode, hubNameMap, filteredShipments]);

  const handleExportHubReport = () => {
    exportCsv(
      `bao-cao-tong-quan-buu-cuc-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Mã Bưu Cục', 'Tên Bưu Cục', 'Tỉnh/Khu vực', 'Tổng đơn', 'Thành công', 'Tồn kho', 'Quá hạn >48h', 'Sự cố NDR', 'Tổng cước', 'Tổng COD', 'Tỷ lệ đạt %'],
      hubMatrix.map((h) => [
        h.hubCode,
        h.hubName,
        h.district,
        h.total,
        h.delivered,
        h.inventory,
        h.overdue48,
        h.incidents,
        h.revenue,
        h.codTotal,
        h.deliveryRate,
      ]),
    );
    vmToast.success(`Đã xuất báo cáo Excel cho ${hubMatrix.length} bưu cục Văn Minh.`);
  };

  const hubColumns: ColumnsType<HubMatrixRow> = [
    {
      title: 'Bưu cục Văn Minh',
      dataIndex: 'hubName',
      fixed: 'left',
      width: 230,
      render: (_, r) => (
        <div>
          <div style={{ fontWeight: 600, color: VANMINH_COLORS.textPrimary }}>{r.hubName}</div>
          <Text type="secondary" style={{ fontSize: 12 }}>{r.hubCode}</Text>
        </div>
      ),
    },
    { title: 'Khu vực / Tỉnh', dataIndex: 'district', width: 150 },
    {
      title: 'Tổng đơn',
      dataIndex: 'total',
      align: 'right',
      sorter: (a, b) => a.total - b.total,
      render: (v: number) => <strong>{v}</strong>,
    },
    {
      title: 'Thành công',
      dataIndex: 'delivered',
      align: 'right',
      sorter: (a, b) => a.delivered - b.delivered,
      render: (v: number) => <Tag color="green">{v}</Tag>,
    },
    { title: 'Tồn kho', dataIndex: 'inventory', align: 'right', sorter: (a, b) => a.inventory - b.inventory },
    {
      title: 'Quá hạn >48h',
      dataIndex: 'overdue48',
      align: 'right',
      sorter: (a, b) => a.overdue48 - b.overdue48,
      render: (v: number) => (v > 0 ? <Tag color="red">{v}</Tag> : <span>0</span>),
    },
    {
      title: 'Sự cố NDR',
      dataIndex: 'incidents',
      align: 'right',
      sorter: (a, b) => a.incidents - b.incidents,
      render: (v: number) => (v > 0 ? <Tag color="orange">{v}</Tag> : <span>0</span>),
    },
    {
      title: 'Doanh thu cước',
      dataIndex: 'revenue',
      align: 'right',
      sorter: (a, b) => a.revenue - b.revenue,
      render: (v: number) => formatCurrency(v),
    },
    {
      title: 'Thu hộ COD',
      dataIndex: 'codTotal',
      align: 'right',
      sorter: (a, b) => a.codTotal - b.codTotal,
      render: (v: number) => formatCurrency(v),
    },
    {
      title: 'Tỷ lệ đạt',
      dataIndex: 'deliveryRate',
      align: 'right',
      sorter: (a, b) => a.deliveryRate - b.deliveryRate,
      render: (v: number) => <strong>{v}%</strong>,
    },
  ];

  return (
    <div style={{ padding: '24px 24px 36px', background: VANMINH_COLORS.bgLayout, minHeight: '100%' }}>
      <Space orientation="vertical" size={24} style={{ width: '100%' }}>
        <VmPageHeader
          breadcrumb="Báo cáo điều hành • Bưu Chính Văn Minh"
          title="Trung tâm Báo cáo Tổng hợp Ban Giám đốc"
          subtitle="Theo dõi toàn cảnh sản lượng từng bưu cục, cơ cấu dịch vụ, dòng tiền COD 6 cấp, tồn kho SLA và cảnh báo thất thoát."
          extra={
            <>
              <Button
                icon={<ReloadOutlined />}
                onClick={() => {
                  shipmentsQuery.refetch();
                  ndrQuery.refetch();
                  tasksQuery.refetch();
                }}
              >
                Làm mới
              </Button>
              <Button type="primary" icon={<DownloadOutlined />} onClick={handleExportHubReport}>
                Xuất Excel Báo cáo
              </Button>
            </>
          }
        />

        {/* Filter Bar */}
        <Card size="small" style={{ borderRadius: 10, borderColor: VANMINH_COLORS.border }}>
          <Row gutter={[12, 12]} align="middle">
            <Col xs={24} md={9}>
              <Input
                allowClear
                prefix={<SearchOutlined style={{ color: VANMINH_COLORS.textMuted }} />}
                placeholder="Tìm mã vận đơn, tên bưu cục, khách hàng..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </Col>
            <Col xs={12} md={4}>
              <Select
                style={{ width: '100%' }}
                value={dateRange}
                onChange={(v) => setDateRange(v as DateRangeKey)}
                options={[
                  { label: '7 ngày gần nhất', value: '7d' },
                  { label: '14 ngày gần nhất', value: '14d' },
                  { label: '30 ngày gần nhất', value: '30d' },
                  { label: 'Toàn bộ dữ liệu', value: 'all' },
                ]}
              />
            </Col>
            <Col xs={12} md={6}>
              <Select
                showSearch
                optionFilterProp="label"
                style={{ width: '100%' }}
                value={selectedHub}
                onChange={setSelectedHub}
                options={[
                  { label: `Tất cả bưu cục (${vmHubOptions.length})`, value: 'ALL' },
                  ...vmHubOptions.map((h) => ({ label: `${h.code} — ${h.name}`, value: h.code })),
                ]}
              />
            </Col>
            <Col xs={24} md={5}>
              <Select
                style={{ width: '100%' }}
                value={selectedService}
                onChange={setSelectedService}
                options={[
                  { label: 'Tất cả dạng đơn / dịch vụ', value: 'ALL' },
                  ...Object.entries(SERVICE_LABELS).map(([k, label]) => ({ label, value: k })),
                ]}
              />
            </Col>
          </Row>
        </Card>

        {/* 5 Executive KPI Cards */}
        <Row gutter={[16, 16]}>
          <Col xs={24} sm={12} xl={4} style={{ flex: '1 1 200px' }}>
            <VmStatCard
              label="Tổng sản lượng đơn"
              value={summary.total.toLocaleString('vi-VN')}
              subtitle={`Giao thành công: ${summary.deliveredCount} (${summary.deliveryRate}%)`}
              icon={<InboxOutlined />}
              tone="green"
            />
          </Col>
          <Col xs={24} sm={12} xl={5} style={{ flex: '1 1 200px' }}>
            <VmStatCard
              label="Tổng doanh thu cước"
              value={formatCurrency(summary.totalRevenue)}
              subtitle={`Tiền mặt: ${formatShortNumber(summary.cashRevenue)} • QR/CK: ${formatShortNumber(summary.digitalRevenue)}`}
              icon={<RiseOutlined />}
              tone="green"
            />
          </Col>
          <Col xs={24} sm={12} xl={5} style={{ flex: '1 1 200px' }}>
            <VmStatCard
              label="Dòng tiền Thu hộ COD"
              value={formatCurrency(summary.totalCod)}
              subtitle={`Đã thu: ${formatShortNumber(summary.collectedCod)} • Chờ thu: ${formatShortNumber(summary.pendingCod)}`}
              icon={<WalletOutlined />}
              tone="blue"
            />
          </Col>
          <Col xs={24} sm={12} xl={5} style={{ flex: '1 1 200px' }}>
            <VmStatCard
              label="Tồn kho tại Bưu cục"
              value={summary.inventoryCount}
              subtitle={<span style={{ color: '#DC2626', fontWeight: 600 }}>Quá hạn SLA &gt;48h: {summary.overdueInventoryCount} kiện</span>}
              icon={<ClockCircleOutlined />}
              tone="amber"
            />
          </Col>
          <Col xs={24} sm={12} xl={5} style={{ flex: '1 1 200px' }}>
            <VmStatCard
              label="Sự cố & Cảnh báo thất thoát"
              value={summary.incidentCount + summary.zeroFeeCount}
              subtitle={<span style={{ color: '#DC2626', fontWeight: 600 }}>NDR: {summary.incidentCount} • Đơn 0đ: {summary.zeroFeeCount}</span>}
              icon={<AlertOutlined />}
              tone="red"
            />
          </Col>
        </Row>

        {/* Tabs */}
        <Tabs
          activeKey={activeTab}
          onChange={setActiveTab}
          items={[
            {
              key: 'overview',
              label: (
                <span>
                  <ShopOutlined /> Tổng quan Bưu cục &amp; Dạng đơn ({hubMatrix.length})
                </span>
              ),
              children: (
                <Space orientation="vertical" size={16} style={{ width: '100%' }}>
                  <Row gutter={[16, 16]}>
                    <Col xs={24} lg={13}>
                      <Card
                        title="Sản lượng đơn phát sinh & Giao thành công theo ngày"
                        extra={<Tag color="green">Thời gian thực</Tag>}
                        style={{ borderRadius: 10, borderColor: VANMINH_COLORS.border }}
                      >
                        <div style={{ width: '100%', height: 270 }}>
                          <ResponsiveContainer>
                            <BarChart data={dailySeries}>
                              <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                              <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#64748B' }} />
                              <YAxis tick={{ fontSize: 12, fill: '#64748B' }} />
                              <Tooltip />
                              <Legend />
                              <Bar dataKey="orders" name="Đơn phát sinh" fill="#0C7D41" radius={[4, 4, 0, 0]} />
                              <Bar dataKey="delivered" name="Giao thành công" fill="#86EFAC" radius={[4, 4, 0, 0]} />
                            </BarChart>
                          </ResponsiveContainer>
                        </div>
                      </Card>
                    </Col>
                    <Col xs={24} lg={11}>
                      <Card
                        title="Cơ cấu Các dạng đơn hàng & Dịch vụ"
                        extra={<Tag>{serviceBreakdown.length} dịch vụ</Tag>}
                        style={{ borderRadius: 10, borderColor: VANMINH_COLORS.border }}
                      >
                        <div style={{ width: '100%', height: 270 }}>
                          <ResponsiveContainer>
                            <PieChart>
                              <Pie
                                data={serviceBreakdown}
                                dataKey="count"
                                nameKey="name"
                                cx="50%"
                                cy="50%"
                                innerRadius={56}
                                outerRadius={92}
                                paddingAngle={3}
                              >
                                {serviceBreakdown.map((entry, idx) => (
                                  <Cell key={entry.code} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                                ))}
                              </Pie>
                              <Tooltip formatter={(val) => [`${val} đơn`, 'Sản lượng']} />
                              <Legend />
                            </PieChart>
                          </ResponsiveContainer>
                        </div>
                      </Card>
                    </Col>
                  </Row>

                  <VmDataTable<HubMatrixRow>
                    title="Ma trận Hiệu suất Toàn bộ Bưu cục Văn Minh"
                    subtitle="Click vào một dòng bưu cục để mở Drawer xem chi tiết đơn phát sinh, tồn kho và sự cố."
                    totalBadge={hubMatrix.length}
                    columns={hubColumns}
                    dataSource={hubMatrix}
                    onExportCsv={handleExportHubReport}
                    toolbarExtra={
                      <Link to={routePaths.opsMetricsReport}>
                        <Button type="link" icon={<ArrowRightOutlined />} iconPlacement="end">
                          Báo cáo vận hành chi tiết
                        </Button>
                      </Link>
                    }
                    onRow={(record) => ({
                      onClick: () => setDrawerHubCode(record.hubCode),
                      style: { cursor: 'pointer' },
                    })}
                  />
                </Space>
              ),
            },
            {
              key: 'finance',
              label: (
                <span>
                  <DollarOutlined /> Doanh thu, Thanh toán &amp; Nộp tiền COD
                </span>
              ),
              children: (
                <Row gutter={[16, 16]}>
                  <Col xs={24} lg={11}>
                    <VmDataTable
                      title="Doanh thu theo Phương thức Thanh toán"
                      pagination={false}
                      dataSource={paymentMethodRows}
                      toolbarExtra={
                        <Link to={routePaths.comingSoonDebtReport}>
                          <Button type="primary" size="small" icon={<BankOutlined />}>
                            Mở Công nợ &amp; COD 6 cấp
                          </Button>
                        </Link>
                      }
                      columns={[
                        { title: 'Phương thức', dataIndex: 'label', render: (v: string) => <strong>{v}</strong> },
                        { title: 'Số đơn', dataIndex: 'count', align: 'right' },
                        { title: 'Tổng cước', dataIndex: 'fee', align: 'right', render: (v: number) => formatCurrency(v) },
                        { title: 'Tổng COD', dataIndex: 'cod', align: 'right', render: (v: number) => formatCurrency(v) },
                      ]}
                    />
                  </Col>
                  <Col xs={24} lg={13}>
                    <VmDataTable
                      title="Kiểm soát Hạn mức Nộp tiền COD của Bưu tá"
                      subtitle={`Ngưỡng cảnh báo công nợ Shipper: ${formatCurrency(SHIPPER_DEBT_LIMIT)}`}
                      dataSource={courierCodRows}
                      columns={[
                        { title: 'Nhân viên giao', dataIndex: 'courierName', render: (v: string) => <strong>{v}</strong> },
                        { title: 'Bưu cục', dataIndex: 'hubName' },
                        { title: 'Đơn đã giao', dataIndex: 'deliveredCount', align: 'right' },
                        { title: 'COD đang giữ', dataIndex: 'codHolding', align: 'right', render: (v: number) => <strong>{formatCurrency(v)}</strong> },
                        {
                          title: 'Hạn mức',
                          dataIndex: 'codHolding',
                          render: (v: number) =>
                            v > SHIPPER_DEBT_LIMIT ? (
                              <Tag color="red">Vượt hạn mức</Tag>
                            ) : (
                              <Tag color="green">Trong hạn mức</Tag>
                            ),
                        },
                      ]}
                    />
                  </Col>
                </Row>
              ),
            },
            {
              key: 'incidents',
              label: (
                <span>
                  <AlertOutlined /> Sự cố NDR &amp; Cảnh báo Thất thoát ({incidentShipments.length})
                </span>
              ),
              children: (
                <Space orientation="vertical" size={14} style={{ width: '100%' }}>
                  <Row gutter={[14, 14]}>
                    <Col xs={24} md={12}>
                      <Alert
                        type="error"
                        showIcon
                        message={`Đơn chưa có cước phí (0 ₫): ${summary.zeroFeeCount} đơn`}
                        description="Kiểm tra đối chiếu bảng giá cước trước khi chốt ca và đối soát công nợ."
                      />
                    </Col>
                    <Col xs={24} md={12}>
                      <Alert
                        type="warning"
                        showIcon
                        message={`Đơn sự cố / giao thất bại (NDR): ${summary.incidentCount} đơn`}
                        description="Ưu tiên điều phối giao lại hoặc xử lý hoàn hàng theo SLA bưu cục."
                      />
                    </Col>
                  </Row>
                  <VmDataTable
                    title="Danh sách Chi tiết Đơn Sự cố & Cảnh báo Cước 0đ"
                    totalBadge={incidentShipments.length}
                    rowKey="id"
                    dataSource={incidentShipments}
                    columns={[
                      { title: 'Mã vận đơn', dataIndex: 'shipmentCode', render: (code: string) => <CopyableShipmentCode code={code} /> },
                      {
                        title: 'Cảnh báo / Trạng thái',
                        render: (_, s) =>
                          resolveFee(s) === 0 ? (
                            <Tag color="red">Cảnh báo cước 0đ</Tag>
                          ) : (
                            <Tag color="orange">{formatShipmentStatusLabel(s.currentStatus)}</Tag>
                          ),
                      },
                      { title: 'Bưu cục phát sinh', render: (_, s) => hubNameMap.get(resolveHubCode(s))?.name || resolveHubCode(s) },
                      { title: 'Bưu cục giữ hàng', render: (_, s) => hubNameMap.get(resolveHoldingHubCode(s))?.name || resolveHoldingHubCode(s) },
                      {
                        title: 'Nguyên nhân / Ghi chú',
                        render: (_, s) => String(getMeta(s).ndrReason || (resolveFee(s) === 0 ? 'Thiếu cấu hình cước phí' : 'Cần điều phối giao lại')),
                      },
                      { title: 'Cước phí', align: 'right', render: (_, s) => formatCurrency(resolveFee(s)) },
                      { title: 'COD', align: 'right', render: (_, s) => formatCurrency(resolveCod(s)) },
                    ]}
                  />
                </Space>
              ),
            },
            {
              key: 'inventory',
              label: (
                <span>
                  <ClockCircleOutlined /> Tồn kho &amp; Tuổi tồn SLA ({inventoryItems.length})
                </span>
              ),
              children: (
                <VmDataTable
                  title="Danh sách Hàng tồn kho lâu nhất tại các Bưu cục"
                  subtitle="Sắp xếp giảm dần theo tuổi tồn (giờ) để ưu tiên giải phóng hàng vượt SLA."
                  totalBadge={inventoryItems.length}
                  dataSource={inventoryItems}
                  toolbarExtra={
                    <Link to={routePaths.opsMetricsDeadlineInventory}>
                      <Button type="primary" size="small">
                        Mở Kiểm kê kho chuyên sâu
                      </Button>
                    </Link>
                  }
                  columns={[
                    { title: 'Mã vận đơn', render: (_, r) => <CopyableShipmentCode code={r.shipment.shipmentCode} /> },
                    { title: 'Trạng thái', render: (_, r) => <Tag>{formatShipmentStatusLabel(r.shipment.currentStatus)}</Tag> },
                    {
                      title: 'Bưu cục đang giữ',
                      render: (_, r) => (
                        <div>
                          <strong>{hubNameMap.get(r.holdingHub)?.name || r.holdingHub}</strong>
                          <div><Text type="secondary" style={{ fontSize: 12 }}>{r.holdingHub}</Text></div>
                        </div>
                      ),
                    },
                    { title: 'Dịch vụ', render: (_, r) => SERVICE_LABELS[resolveService(r.shipment)] || resolveService(r.shipment) },
                    {
                      title: 'Tuổi tồn',
                      dataIndex: 'ageHours',
                      align: 'right',
                      sorter: (a, b) => a.ageHours - b.ageHours,
                      render: (h: number) => (
                        <Tag color={h > 72 ? 'red' : h >= 48 ? 'orange' : 'green'}>{h} giờ</Tag>
                      ),
                    },
                    { title: 'COD', align: 'right', render: (_, r) => formatCurrency(resolveCod(r.shipment)) },
                  ]}
                />
              ),
            },
          ]}
        />
      </Space>

      {/* Hub Detail Drawer */}
      <Drawer
        title={drawerData ? `${drawerData.hubName} (${drawerData.hubCode})` : ''}
        placement="right"
        size="default"
        open={Boolean(drawerData)}
        onClose={() => setDrawerHubCode(null)}
      >
        {drawerData && (
          <Space orientation="vertical" size={16} style={{ width: '100%' }}>
            <Descriptions bordered size="small" column={1}>
              <Descriptions.Item label="Địa chỉ">{drawerData.addressLine || drawerData.district}</Descriptions.Item>
              <Descriptions.Item label="Hotline bưu cục"><strong>{drawerData.phone}</strong></Descriptions.Item>
              <Descriptions.Item label="Tổng đơn liên quan"><strong>{drawerData.items.length}</strong></Descriptions.Item>
              <Descriptions.Item label="Đang tồn kho">{drawerData.inventory.length} kiện</Descriptions.Item>
              <Descriptions.Item label="Sự cố / NDR">
                <Tag color={drawerData.incidents.length > 0 ? 'red' : 'green'}>{drawerData.incidents.length} đơn</Tag>
              </Descriptions.Item>
            </Descriptions>

            <VmDataTable
              title="Đơn hàng gần nhất tại bưu cục"
              defaultDensity="small"
              rowKey="id"
              pagination={{ pageSize: 8 }}
              dataSource={drawerData.items}
              columns={[
                { title: 'Mã đơn', dataIndex: 'shipmentCode', render: (c: string) => <CopyableShipmentCode code={c} /> },
                { title: 'Trạng thái', dataIndex: 'currentStatus', render: (st: string) => <Tag>{formatShipmentStatusLabel(st)}</Tag> },
                { title: 'Cước', align: 'right', render: (_, s) => formatCurrency(resolveFee(s)) },
              ]}
            />
          </Space>
        )}
      </Drawer>
    </div>
  );
}
