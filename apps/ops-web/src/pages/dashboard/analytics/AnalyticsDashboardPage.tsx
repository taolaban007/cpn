import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertOctagon,
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  Download,
  FileWarning,
  Filter,
  Layers,
  Package,
  RefreshCw,
  Search,
  ShieldAlert,
  TrendingUp,
  Truck,
  Wallet,
  Warehouse,
  X,
} from 'lucide-react';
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

import { useHubsQuery } from '../../../features/masterdata/masterdata.api';
import { useNdrCasesQuery } from '../../../features/ndr/ndr.api';
import { useShipmentsQuery } from '../../../features/shipments/shipments.api';
import type { ShipmentListItemDto } from '../../../features/shipments/shipments.types';
import { useTasksQuery } from '../../../features/tasks/tasks.api';
import { routePaths } from '../../../navigation/routes';
import { useAuthStore } from '../../../store/authStore';
import { formatShipmentStatusLabel } from '../../../utils/logisticsLabels';
import { CopyableShipmentCode } from '../../shared/CopyableShipmentCode';
import './AnalyticsDashboard.css';

type ExecutiveTab = 'overview' | 'finance' | 'incidents' | 'inventory';
type DateRangeKey = '7d' | '14d' | '30d' | 'all';

const SERVICE_LABELS: Record<string, string> = {
  STANDARD: 'Chuyển phát tiêu chuẩn',
  EXPRESS: 'Hỏa tốc Văn Minh',
  SAVING: 'Chuyển phát tiết kiệm',
  BULK: 'Hàng lô / Tải nhanh',
  COD_PRIORITY: 'Thu hộ COD ưu tiên',
};

const PAYMENT_LABELS: Record<string, string> = {
  CASH: 'Tiền mặt tại quầy',
  VIETQR: 'VietQR / QR Code',
  BANK_TRANSFER: 'Chuyển khoản',
  MONTHLY_DEBT: 'Công nợ tháng',
};

const CHART_COLORS = ['#0C7D41', '#16A34A', '#0284C7', '#D97706', '#7C3AED', '#DC2626'];
const DELIVERED_STATUSES = new Set(['DELIVERED']);
const INCIDENT_STATUSES = new Set(['NDR_CREATED', 'DELIVERY_FAILED', 'EXCEPTION', 'RETURN_STARTED']);
const INVENTORY_STATUSES = new Set(['CREATED', 'PICKUP_COMPLETED', 'SCAN_INBOUND', 'IN_TRANSIT', 'TASK_ASSIGNED']);
const SHIPPER_DEBT_LIMIT = 15000000;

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
  const fee = shipment.shippingFee ?? (typeof meta.shippingFee === 'number' ? meta.shippingFee : Number(meta.shippingFee || 0));
  return Number.isFinite(fee) ? fee : 0;
}

function resolveCod(shipment: ShipmentListItemDto): number {
  const meta = getMeta(shipment);
  const cod = shipment.codAmount ?? (typeof meta.codAmount === 'number' ? meta.codAmount : Number(meta.codAmount || 0));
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
  const csv = '\uFEFF' + [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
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
  const [activeTab, setActiveTab] = useState<ExecutiveTab>('overview');
  const [dateRange, setDateRange] = useState<DateRangeKey>('30d');
  const [selectedHub, setSelectedHub] = useState<string>('ALL');
  const [selectedService, setSelectedService] = useState<string>('ALL');
  const [searchTerm, setSearchTerm] = useState<string>('');
  const [drawerHubCode, setDrawerHubCode] = useState<string | null>(null);

  const shipmentsQuery = useShipmentsQuery(accessToken, {});
  const hubsQuery = useHubsQuery(accessToken, {});
  const ndrQuery = useNdrCasesQuery(accessToken, {});
  const tasksQuery = useTasksQuery(accessToken, {});

  const hubNameMap = useMemo(() => {
    const map = new Map<string, { name: string; district: string; phone: string; addressLine: string }>();
    const rawHubs = Array.isArray(hubsQuery.data) ? hubsQuery.data : ((hubsQuery.data as { items?: typeof hubsQuery.data } | undefined)?.items || []);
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
  }, [hubsQuery.data]);

  const vmHubOptions = useMemo(() => {
    const rawHubs = Array.isArray(hubsQuery.data) ? hubsQuery.data : ((hubsQuery.data as { items?: typeof hubsQuery.data } | undefined)?.items || []);
    return rawHubs
      .filter((h) => h.level === 3)
      .sort((a, b) => a.code.localeCompare(b.code));
  }, [hubsQuery.data]);

  const filteredShipments = useMemo(() => {
    const all = Array.isArray(shipmentsQuery.data)
      ? shipmentsQuery.data
      : ((shipmentsQuery.data as { items?: ShipmentListItemDto[] } | undefined)?.items || []);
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
    const map = new Map<string, { date: string; orders: number; delivered: number; revenue: number; cod: number }>();
    for (const s of filteredShipments) {
      const d = new Date(s.createdAt);
      if (Number.isNaN(d.getTime())) continue;
      const key = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
      const row = map.get(key) || { date: key, orders: 0, delivered: 0, revenue: 0, cod: 0 };
      row.orders += 1;
      if (DELIVERED_STATUSES.has(s.currentStatus)) row.delivered += 1;
      row.revenue += resolveFee(s);
      row.cod += resolveCod(s);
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

  const hubMatrix = useMemo(() => {
    const map = new Map<
      string,
      {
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
      }
    >();

    for (const s of filteredShipments) {
      const hubCode = resolveHubCode(s);
      const info = hubNameMap.get(hubCode);
      const row = map.get(hubCode) || {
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

    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [filteredShipments, hubNameMap]);

  const paymentMethodRows = useMemo(() => {
    const map = new Map<string, { method: string; label: string; count: number; fee: number; cod: number }>();
    for (const s of filteredShipments) {
      const method = resolvePaymentMethod(s);
      const row = map.get(method) || { method, label: PAYMENT_LABELS[method] || method, count: 0, fee: 0, cod: 0 };
      row.count += 1;
      row.fee += resolveFee(s);
      row.cod += resolveCod(s);
      map.set(method, row);
    }
    return Array.from(map.values()).sort((a, b) => b.fee - a.fee);
  }, [filteredShipments]);

  const courierCodRows = useMemo(() => {
    const map = new Map<string, { courierName: string; hubName: string; deliveredCount: number; codHolding: number; feeHolding: number }>();
    for (const s of filteredShipments) {
      if (!DELIVERED_STATUSES.has(s.currentStatus)) continue;
      const meta = getMeta(s);
      const courierName = String(meta.assignedCourierName || 'Bưu tá Văn Minh');
      const hubCode = resolveHoldingHubCode(s);
      const hubName = hubNameMap.get(hubCode)?.name || hubCode;
      const key = `${courierName}__${hubCode}`;
      const row = map.get(key) || { courierName, hubName, deliveredCount: 0, codHolding: 0, feeHolding: 0 };
      row.deliveredCount += 1;
      row.codHolding += resolveCod(s);
      if (resolvePaymentMethod(s) === 'CASH') row.feeHolding += resolveFee(s);
      map.set(key, row);
    }
    return Array.from(map.values()).sort((a, b) => b.codHolding - a.codHolding);
  }, [filteredShipments, hubNameMap]);

  const incidentShipments = useMemo(() => {
    return filteredShipments
      .filter((s) => INCIDENT_STATUSES.has(s.currentStatus) || (resolveFee(s) === 0 && s.currentStatus !== 'CANCELLED'))
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
  }, [filteredShipments]);

  const ndrReasonBreakdown = useMemo(() => {
    const map = new Map<string, number>();
    for (const s of filteredShipments) {
      if (!INCIDENT_STATUSES.has(s.currentStatus)) continue;
      const meta = getMeta(s);
      const reason = String(meta.ndrReason || 'Chưa cập nhật lý do sự cố');
      map.set(reason, (map.get(reason) || 0) + 1);
    }
    return Array.from(map.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [filteredShipments]);

  const inventoryItems = useMemo(() => {
    return filteredShipments
      .filter((s) => INVENTORY_STATUSES.has(s.currentStatus))
      .map((s) => ({
        shipment: s,
        ageHours: resolveAgeHours(s.createdAt),
        holdingHub: resolveHoldingHubCode(s),
      }))
      .sort((a, b) => b.ageHours - a.ageHours);
  }, [filteredShipments]);

  const inventoryBuckets = useMemo(() => {
    const buckets = [
      { label: 'Bình thường (<24h)', count: 0, tone: 'success' },
      { label: 'Theo dõi (24–48h)', count: 0, tone: 'info' },
      { label: 'Cảnh báo (48–72h)', count: 0, tone: 'warning' },
      { label: 'Quá hạn (>72h)', count: 0, tone: 'danger' },
    ];
    for (const item of inventoryItems) {
      if (item.ageHours < 24) buckets[0].count += 1;
      else if (item.ageHours < 48) buckets[1].count += 1;
      else if (item.ageHours <= 72) buckets[2].count += 1;
      else buckets[3].count += 1;
    }
    return buckets;
  }, [inventoryItems]);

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
      ['Mã Bưu Cục', 'Tên Bưu Cục', 'Tỉnh/Khu vực', 'Tổng đơn', 'Giao thành công', 'Đang xử lý', 'Tồn kho', 'Quá hạn >48h', 'Sự cố/NDR', 'Đơn 0đ', 'Tổng cước', 'Tổng COD'],
      hubMatrix.map((h) => [
        h.hubCode,
        h.hubName,
        h.district,
        h.total,
        h.delivered,
        h.inProgress,
        h.inventory,
        h.overdue48,
        h.incidents,
        h.zeroFee,
        h.revenue,
        h.codTotal,
      ]),
    );
  };

  return (
    <div className="analytics-dash vm-exec-report">
      {/* Header */}
      <header className="analytics-dash__header">
        <div>
          <div className="vm-exec-breadcrumb">Báo cáo điều hành • Bưu Chính Văn Minh</div>
          <h1 className="analytics-dash__title">
            <span className="analytics-dash__title-icon">
              <BarChart3 size={20} />
            </span>
            Trung tâm Báo cáo Tổng hợp Ban Giám đốc
          </h1>
          <p className="vm-exec-subtitle">
            Theo dõi toàn cảnh sản lượng sinh ra tại các bưu cục, cơ cấu dịch vụ, dòng tiền COD 6 cấp, tồn kho SLA và cảnh báo sự cố thất thoát.
          </p>
        </div>
        <div className="vm-exec-actions">
          <button
            type="button"
            className="vm-btn vm-btn--ghost"
            onClick={() => {
              shipmentsQuery.refetch();
              ndrQuery.refetch();
              tasksQuery.refetch();
            }}
          >
            <RefreshCw size={15} />
            Làm mới
          </button>
          <button type="button" className="vm-btn vm-btn--primary" onClick={handleExportHubReport}>
            <Download size={15} />
            Xuất Excel Báo cáo
          </button>
        </div>
      </header>

      {/* Filter Bar */}
      <section className="vm-exec-filters">
        <div className="vm-exec-filter-field vm-exec-filter-field--search">
          <Search size={15} />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Tìm mã vận đơn, tên bưu cục, khách hàng..."
          />
        </div>
        <div className="vm-exec-filter-field">
          <Filter size={14} />
          <select value={dateRange} onChange={(e) => setDateRange(e.target.value as DateRangeKey)}>
            <option value="7d">7 ngày gần nhất</option>
            <option value="14d">14 ngày gần nhất</option>
            <option value="30d">30 ngày gần nhất</option>
            <option value="all">Toàn bộ dữ liệu</option>
          </select>
        </div>
        <div className="vm-exec-filter-field">
          <Building2 size={14} />
          <select value={selectedHub} onChange={(e) => setSelectedHub(e.target.value)}>
            <option value="ALL">Tất cả bưu cục ({vmHubOptions.length})</option>
            {vmHubOptions.map((h) => (
              <option key={h.code} value={h.code}>
                {h.code} — {h.name}
              </option>
            ))}
          </select>
        </div>
        <div className="vm-exec-filter-field">
          <Layers size={14} />
          <select value={selectedService} onChange={(e) => setSelectedService(e.target.value)}>
            <option value="ALL">Tất cả dạng đơn / dịch vụ</option>
            {Object.entries(SERVICE_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </section>

      {/* 5 Executive KPI Cards */}
      <section className="vm-exec-kpi-grid">
        <article className="vm-kpi-card">
          <div className="vm-kpi-card__top">
            <span>Tổng sản lượng đơn</span>
            <Package size={18} className="vm-kpi-icon vm-kpi-icon--green" />
          </div>
          <strong className="vm-kpi-value">{summary.total.toLocaleString('vi-VN')}</strong>
          <div className="vm-kpi-sub">
            Giao thành công: <b>{summary.deliveredCount}</b> ({summary.deliveryRate}%)
          </div>
        </article>

        <article className="vm-kpi-card">
          <div className="vm-kpi-card__top">
            <span>Tổng doanh thu cước</span>
            <TrendingUp size={18} className="vm-kpi-icon vm-kpi-icon--green" />
          </div>
          <strong className="vm-kpi-value">{formatCurrency(summary.totalRevenue)}</strong>
          <div className="vm-kpi-sub">
            Tiền mặt: {formatShortNumber(summary.cashRevenue)} • QR/CK: {formatShortNumber(summary.digitalRevenue)}
          </div>
        </article>

        <article className="vm-kpi-card">
          <div className="vm-kpi-card__top">
            <span>Dòng tiền Thu hộ COD</span>
            <Wallet size={18} className="vm-kpi-icon vm-kpi-icon--blue" />
          </div>
          <strong className="vm-kpi-value">{formatCurrency(summary.totalCod)}</strong>
          <div className="vm-kpi-sub">
            Đã thu: <b>{formatShortNumber(summary.collectedCod)}</b> • Chờ thu: {formatShortNumber(summary.pendingCod)}
          </div>
        </article>

        <article className="vm-kpi-card">
          <div className="vm-kpi-card__top">
            <span>Tồn kho tại Bưu cục</span>
            <Warehouse size={18} className="vm-kpi-icon vm-kpi-icon--amber" />
          </div>
          <strong className="vm-kpi-value">{summary.inventoryCount}</strong>
          <div className="vm-kpi-sub vm-kpi-sub--danger">
            Quá hạn SLA &gt;48h: <b>{summary.overdueInventoryCount} kiện</b>
          </div>
        </article>

        <article className="vm-kpi-card">
          <div className="vm-kpi-card__top">
            <span>Sự cố & Cảnh báo thất thoát</span>
            <ShieldAlert size={18} className="vm-kpi-icon vm-kpi-icon--red" />
          </div>
          <strong className="vm-kpi-value">{summary.incidentCount + summary.zeroFeeCount}</strong>
          <div className="vm-kpi-sub vm-kpi-sub--danger">
            NDR/Sự cố: <b>{summary.incidentCount}</b> • Đơn 0đ: <b>{summary.zeroFeeCount}</b>
          </div>
        </article>
      </section>

      {/* Navigation Tabs */}
      <nav className="vm-exec-tabs">
        <button
          type="button"
          className={`vm-exec-tab ${activeTab === 'overview' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('overview')}
        >
          <Building2 size={16} />
          Tổng quan Bưu cục & Dạng đơn ({hubMatrix.length})
        </button>
        <button
          type="button"
          className={`vm-exec-tab ${activeTab === 'finance' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('finance')}
        >
          <CreditCard size={16} />
          Doanh thu, Thanh toán & Nộp tiền COD
        </button>
        <button
          type="button"
          className={`vm-exec-tab ${activeTab === 'incidents' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('incidents')}
        >
          <AlertTriangle size={16} />
          Sự cố NDR & Cảnh báo Thất thoát ({incidentShipments.length})
        </button>
        <button
          type="button"
          className={`vm-exec-tab ${activeTab === 'inventory' ? 'is-active' : ''}`}
          onClick={() => setActiveTab('inventory')}
        >
          <Clock size={16} />
          Tồn kho & Tuổi tồn SLA ({inventoryItems.length})
        </button>
      </nav>

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="vm-exec-tab-body">
          <div className="vm-charts-grid">
            <div className="vm-panel">
              <div className="vm-panel__head">
                <h3>Sản lượng đơn phát sinh & Giao thành công theo ngày</h3>
                <span className="vm-badge vm-badge--green">Theo thời gian thực</span>
              </div>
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
            </div>

            <div className="vm-panel">
              <div className="vm-panel__head">
                <h3>Cơ cấu Các dạng đơn hàng & Dịch vụ</h3>
                <span className="vm-badge vm-badge--neutral">{serviceBreakdown.length} loại dịch vụ</span>
              </div>
              <div style={{ width: '100%', height: 270 }}>
                <ResponsiveContainer>
                  <PieChart>
                    <Pie
                      data={serviceBreakdown}
                      dataKey="count"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={55}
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
            </div>
          </div>

          {/* Hub Matrix Table */}
          <div className="vm-panel">
            <div className="vm-panel__head">
              <div>
                <h3>Ma trận Hiệu suất Toàn bộ Bưu cục Văn Minh</h3>
                <p>Click vào một bưu cục để xem chi tiết đơn sinh ra, tồn kho và sự cố của bưu cục đó.</p>
              </div>
              <Link to={routePaths.opsMetricsReport} className="vm-link-pill">
                Xem Báo cáo vận hành chi tiết <ArrowUpRight size={14} />
              </Link>
            </div>
            <div className="vm-table-wrap">
              <table className="vm-table">
                <thead>
                  <tr>
                    <th>Bưu cục</th>
                    <th>Khu vực / Tỉnh</th>
                    <th className="num">Tổng đơn</th>
                    <th className="num">Thành công</th>
                    <th className="num">Tồn kho</th>
                    <th className="num">Quá hạn &gt;48h</th>
                    <th className="num">Sự cố NDR</th>
                    <th className="num">Doanh thu cước</th>
                    <th className="num">Thu hộ COD</th>
                    <th className="num">Tỷ lệ đạt</th>
                  </tr>
                </thead>
                <tbody>
                  {hubMatrix.map((h) => {
                    const rate = h.total > 0 ? Math.round((h.delivered / h.total) * 100) : 0;
                    return (
                      <tr key={h.hubCode} className="vm-table-row-clickable" onClick={() => setDrawerHubCode(h.hubCode)}>
                        <td>
                          <div className="vm-cell-strong">{h.hubName}</div>
                          <div className="vm-cell-muted">{h.hubCode}</div>
                        </td>
                        <td>{h.district}</td>
                        <td className="num"><b>{h.total}</b></td>
                        <td className="num"><span className="vm-badge vm-badge--green">{h.delivered}</span></td>
                        <td className="num">{h.inventory}</td>
                        <td className="num">
                          {h.overdue48 > 0 ? <span className="vm-badge vm-badge--red">{h.overdue48}</span> : '0'}
                        </td>
                        <td className="num">
                          {h.incidents > 0 ? <span className="vm-badge vm-badge--amber">{h.incidents}</span> : '0'}
                        </td>
                        <td className="num">{formatCurrency(h.revenue)}</td>
                        <td className="num">{formatCurrency(h.codTotal)}</td>
                        <td className="num"><b>{rate}%</b></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: FINANCE & COD */}
      {activeTab === 'finance' && (
        <div className="vm-exec-tab-body">
          <div className="vm-charts-grid">
            <div className="vm-panel">
              <div className="vm-panel__head">
                <h3>Doanh thu theo Phương thức Thanh toán</h3>
                <Link to={routePaths.comingSoonDebtReport} className="vm-link-pill">
                  Mở Báo cáo Công nợ &amp; Nộp tiền 6 cấp <ArrowUpRight size={14} />
                </Link>
              </div>
              <div className="vm-table-wrap">
                <table className="vm-table">
                  <thead>
                    <tr>
                      <th>Phương thức</th>
                      <th className="num">Số vận đơn</th>
                      <th className="num">Tổng cước vận chuyển</th>
                      <th className="num">Tổng tiền thu hộ COD</th>
                    </tr>
                  </thead>
                  <tbody>
                    {paymentMethodRows.map((row) => (
                      <tr key={row.method}>
                        <td><b>{row.label}</b></td>
                        <td className="num">{row.count}</td>
                        <td className="num">{formatCurrency(row.fee)}</td>
                        <td className="num">{formatCurrency(row.cod)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="vm-panel">
              <div className="vm-panel__head">
                <h3>Kiểm soát Hạn mức Nộp tiền COD của Bưu tá</h3>
                <span className="vm-badge vm-badge--amber">Ngưỡng cảnh báo: {formatCurrency(SHIPPER_DEBT_LIMIT)}</span>
              </div>
              <div className="vm-table-wrap">
                <table className="vm-table">
                  <thead>
                    <tr>
                      <th>Nhân viên giao</th>
                      <th>Bưu cục</th>
                      <th className="num">Đơn đã giao</th>
                      <th className="num">COD đang giữ</th>
                      <th>Trạng thái hạn mức</th>
                    </tr>
                  </thead>
                  <tbody>
                    {courierCodRows.slice(0, 12).map((c) => {
                      const overLimit = c.codHolding > SHIPPER_DEBT_LIMIT;
                      return (
                        <tr key={`${c.courierName}-${c.hubName}`}>
                          <td><b>{c.courierName}</b></td>
                          <td>{c.hubName}</td>
                          <td className="num">{c.deliveredCount}</td>
                          <td className="num"><b>{formatCurrency(c.codHolding)}</b></td>
                          <td>
                            {overLimit ? (
                              <span className="vm-badge vm-badge--red">Vượt hạn mức nộp tiền</span>
                            ) : (
                              <span className="vm-badge vm-badge--green">Trong hạn mức</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: INCIDENTS & LOSS ALERTS */}
      {activeTab === 'incidents' && (
        <div className="vm-exec-tab-body">
          <div className="vm-charts-grid">
            <div className="vm-panel">
              <div className="vm-panel__head">
                <h3>Phân tích Nguyên nhân Sự cố / Giao thất bại (NDR)</h3>
                <Link to={routePaths.serviceQualityAbnormalManagement} className="vm-link-pill">
                  Quản lý hàng bất thường <ArrowUpRight size={14} />
                </Link>
              </div>
              <div className="vm-reason-list">
                {ndrReasonBreakdown.length === 0 ? (
                  <p className="vm-empty">Không có sự cố NDR trong bộ lọc hiện tại.</p>
                ) : (
                  ndrReasonBreakdown.map((item) => (
                    <div key={item.name} className="vm-reason-row">
                      <span>{item.name}</span>
                      <span className="vm-badge vm-badge--red">{item.value} đơn</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="vm-panel">
              <div className="vm-panel__head">
                <h3>Cảnh báo Thất thoát &amp; Đơn bất thường</h3>
                <span className="vm-badge vm-badge--red">{summary.zeroFeeCount} đơn 0đ</span>
              </div>
              <div className="vm-alert-summary">
                <div className="vm-alert-box vm-alert-box--danger">
                  <FileWarning size={18} />
                  <div>
                    <b>Đơn chưa có cước phí (0 ₫): {summary.zeroFeeCount} đơn</b>
                    <p>Cần kiểm tra đối chiếu lại bảng giá trước khi chốt ca và đối soát công nợ.</p>
                  </div>
                </div>
                <div className="vm-alert-box vm-alert-box--warning">
                  <AlertOctagon size={18} />
                  <div>
                    <b>Hồ sơ tra soát &amp; khiếu nại: {ndrQuery.data?.items?.length || summary.incidentCount} vụ việc</b>
                    <p>Bao gồm các kiện chậm phát, từ chối nhận và nghi hư hỏng bao bì cần xử lý.</p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="vm-panel">
            <div className="vm-panel__head">
              <h3>Danh sách Chi tiết Đơn Sự cố &amp; Cảnh báo Cước 0đ</h3>
            </div>
            <div className="vm-table-wrap">
              <table className="vm-table">
                <thead>
                  <tr>
                    <th>Mã vận đơn</th>
                    <th>Trạng thái / Cảnh báo</th>
                    <th>Bưu cục phát sinh</th>
                    <th>Bưu cục giữ hàng</th>
                    <th>Nguyên nhân / Ghi chú</th>
                    <th className="num">Cước phí</th>
                    <th className="num">Thu hộ COD</th>
                  </tr>
                </thead>
                <tbody>
                  {incidentShipments.slice(0, 30).map((s) => {
                    const fee = resolveFee(s);
                    const meta = getMeta(s);
                    const originCode = resolveHubCode(s);
                    const holdCode = resolveHoldingHubCode(s);
                    return (
                      <tr key={s.id}>
                        <td>
                          <CopyableShipmentCode code={s.shipmentCode} />
                        </td>
                        <td>
                          {fee === 0 ? (
                            <span className="vm-badge vm-badge--red">Cảnh báo cước 0đ</span>
                          ) : (
                            <span className="vm-badge vm-badge--amber">{formatShipmentStatusLabel(s.currentStatus)}</span>
                          )}
                        </td>
                        <td>{hubNameMap.get(originCode)?.name || originCode}</td>
                        <td>{hubNameMap.get(holdCode)?.name || holdCode}</td>
                        <td>{String(meta.ndrReason || (fee === 0 ? 'Thiếu cấu hình cước phí' : 'Cần điều phối giao lại'))}</td>
                        <td className="num">{formatCurrency(fee)}</td>
                        <td className="num">{formatCurrency(resolveCod(s))}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: INVENTORY & SLA */}
      {activeTab === 'inventory' && (
        <div className="vm-exec-tab-body">
          <div className="vm-bucket-grid">
            {inventoryBuckets.map((b) => (
              <div key={b.label} className={`vm-bucket-card vm-bucket-card--${b.tone}`}>
                <span>{b.label}</span>
                <strong>{b.count} kiện</strong>
              </div>
            ))}
          </div>

          <div className="vm-panel">
            <div className="vm-panel__head">
              <div>
                <h3>Danh sách Hàng tồn kho lâu nhất tại các Bưu cục</h3>
                <p>Ưu tiên xử lý các kiện tồn kho vượt SLA 48 giờ và 72 giờ.</p>
              </div>
              <Link to={routePaths.opsMetricsDeadlineInventory} className="vm-link-pill">
                Mở Module Kiểm kê kho chuyên sâu <ArrowUpRight size={14} />
              </Link>
            </div>
            <div className="vm-table-wrap">
              <table className="vm-table">
                <thead>
                  <tr>
                    <th>Mã vận đơn</th>
                    <th>Trạng thái</th>
                    <th>Bưu cục đang giữ</th>
                    <th>Dịch vụ</th>
                    <th className="num">Tuổi tồn (giờ)</th>
                    <th className="num">COD</th>
                  </tr>
                </thead>
                <tbody>
                  {inventoryItems.slice(0, 35).map(({ shipment: s, ageHours, holdingHub }) => (
                    <tr key={s.id}>
                      <td><CopyableShipmentCode code={s.shipmentCode} /></td>
                      <td>{formatShipmentStatusLabel(s.currentStatus)}</td>
                      <td>
                        <b>{hubNameMap.get(holdingHub)?.name || holdingHub}</b>
                        <div className="vm-cell-muted">{holdingHub}</div>
                      </td>
                      <td>{SERVICE_LABELS[resolveService(s)] || resolveService(s)}</td>
                      <td className="num">
                        <span className={`vm-badge ${ageHours > 72 ? 'vm-badge--red' : ageHours >= 48 ? 'vm-badge--amber' : 'vm-badge--green'}`}>
                          {ageHours}h
                        </span>
                      </td>
                      <td className="num">{formatCurrency(resolveCod(s))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Hub Detail Drawer */}
      {drawerData && (
        <div className="vm-drawer-backdrop" onClick={() => setDrawerHubCode(null)}>
          <aside className="vm-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="vm-drawer__head">
              <div>
                <span className="vm-badge vm-badge--green">{drawerData.hubCode}</span>
                <h2>{drawerData.hubName}</h2>
                <p>{drawerData.addressLine || drawerData.district}</p>
                <p>Hotline bưu cục: <b>{drawerData.phone}</b></p>
              </div>
              <button type="button" className="vm-drawer__close" onClick={() => setDrawerHubCode(null)}>
                <X size={18} />
              </button>
            </div>
            <div className="vm-drawer__stats">
              <div><span>Tổng đơn liên quan</span><b>{drawerData.items.length}</b></div>
              <div><span>Đang tồn kho</span><b>{drawerData.inventory.length}</b></div>
              <div><span>Sự cố / NDR</span><b>{drawerData.incidents.length}</b></div>
            </div>
            <div className="vm-drawer__list">
              <h4>Đơn hàng gần nhất tại bưu cục</h4>
              {drawerData.items.slice(0, 15).map((s) => (
                <div key={s.id} className="vm-drawer__item">
                  <div>
                    <CopyableShipmentCode code={s.shipmentCode} />
                    <div className="vm-cell-muted">{SERVICE_LABELS[resolveService(s)]}</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <span className="vm-badge vm-badge--neutral">{formatShipmentStatusLabel(s.currentStatus)}</span>
                    <div className="vm-cell-muted">{formatCurrency(resolveFee(s))}</div>
                  </div>
                </div>
              ))}
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
