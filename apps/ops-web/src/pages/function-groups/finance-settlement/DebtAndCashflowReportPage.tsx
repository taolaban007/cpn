import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Building2, Download, Search, ShieldAlert, UserCheck, Users, Wallet } from 'lucide-react';

import { useHubsQuery } from '../../../features/masterdata/masterdata.api';
import { useShipmentsQuery } from '../../../features/shipments/shipments.api';
import type { ShipmentListItemDto } from '../../../features/shipments/shipments.types';
import { routePaths } from '../../../navigation/routes';
import { useAuthStore } from '../../../store/authStore';
import '../../dashboard/analytics/AnalyticsDashboard.css';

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
    const rawHubs = Array.isArray(hubsQuery.data) ? hubsQuery.data : ((hubsQuery.data as { items?: typeof hubsQuery.data } | undefined)?.items || []);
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
        code: string;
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
        code: key,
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
    const headers = ['Đối tượng', 'Mã / Tham chiếu', 'Tổng đơn', 'Đã giao', 'COD đã thu chờ nộp', 'COD đang luân chuyển', 'Cước tiền mặt', 'Cước công nợ'];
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
    <div className="analytics-dash vm-exec-report">
      <header className="analytics-dash__header">
        <div>
          <div className="vm-exec-breadcrumb">Tài chính &amp; Đối soát • Chuẩn CPN Văn Minh</div>
          <h1 className="analytics-dash__title">
            <span className="analytics-dash__title-icon">
              <Wallet size={20} />
            </span>
            Báo cáo Công nợ &amp; Nộp tiền COD 6 cấp
          </h1>
          <p className="vm-exec-subtitle">
            Đối soát dòng tiền COD đã thu chờ nộp, hạn mức công nợ bưu tá/bưu cục và công nợ cước khách hàng hợp đồng.
          </p>
        </div>
        <div className="vm-exec-actions">
          <Link to={routePaths.analyticsDashboard} className="vm-btn vm-btn--ghost" style={{ textDecoration: 'none' }}>
            <ArrowLeft size={15} />
            Về Báo cáo Tổng hợp
          </Link>
          <button type="button" className="vm-btn vm-btn--primary" onClick={handleExport}>
            <Download size={15} />
            Xuất Excel Công nợ
          </button>
        </div>
      </header>

      <section className="vm-exec-kpi-grid" style={{ gridTemplateColumns: 'repeat(4, minmax(0, 1fr))' }}>
        <article className="vm-kpi-card">
          <div className="vm-kpi-card__top">
            <span>COD đã thu chờ nộp</span>
            <Wallet size={18} className="vm-kpi-icon vm-kpi-icon--green" />
          </div>
          <strong className="vm-kpi-value">{formatCurrency(totals.codCollected)}</strong>
          <div className="vm-kpi-sub">Từ các đơn đã giao thành công</div>
        </article>
        <article className="vm-kpi-card">
          <div className="vm-kpi-card__top">
            <span>COD đang luân chuyển</span>
            <Building2 size={18} className="vm-kpi-icon vm-kpi-icon--blue" />
          </div>
          <strong className="vm-kpi-value">{formatCurrency(totals.codPending)}</strong>
          <div className="vm-kpi-sub">Đơn đang giao / trung chuyển</div>
        </article>
        <article className="vm-kpi-card">
          <div className="vm-kpi-card__top">
            <span>Cước công nợ tháng</span>
            <Users size={18} className="vm-kpi-icon vm-kpi-icon--amber" />
          </div>
          <strong className="vm-kpi-value">{formatCurrency(totals.feeDebt)}</strong>
          <div className="vm-kpi-sub">Tiền mặt tại quầy: {formatCurrency(totals.feeCash)}</div>
        </article>
        <article className="vm-kpi-card">
          <div className="vm-kpi-card__top">
            <span>Cảnh báo vượt hạn mức</span>
            <ShieldAlert size={18} className="vm-kpi-icon vm-kpi-icon--red" />
          </div>
          <strong className="vm-kpi-value">{totals.overLimitCount}</strong>
          <div className="vm-kpi-sub vm-kpi-sub--danger">Cần thu nộp tiền mặt ngay</div>
        </article>
      </section>

      <nav className="vm-exec-tabs">
        <button type="button" className={`vm-exec-tab ${level === 'agency' ? 'is-active' : ''}`} onClick={() => setLevel('agency')}>
          <Building2 size={16} />
          Theo Bưu cục (Nộp tiền Bưu cục)
        </button>
        <button type="button" className={`vm-exec-tab ${level === 'staff' ? 'is-active' : ''}`} onClick={() => setLevel('staff')}>
          <UserCheck size={16} />
          Theo Nhân viên / Bưu tá (Hạn mức Shipper)
        </button>
        <button type="button" className={`vm-exec-tab ${level === 'customer' ? 'is-active' : ''}`} onClick={() => setLevel('customer')}>
          <Users size={16} />
          Theo Khách hàng / Đối soát công nợ
        </button>
      </nav>

      <section className="vm-exec-filters">
        <div className="vm-exec-filter-field vm-exec-filter-field--search">
          <Search size={15} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm tên bưu cục, nhân viên, khách hàng..."
          />
        </div>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13.5, fontWeight: 500, cursor: 'pointer' }}>
          <input type="checkbox" checked={onlyOverLimit} onChange={(e) => setOnlyOverLimit(e.target.checked)} />
          Chỉ hiện đối tượng vượt hạn mức
        </label>
      </section>

      <div className="vm-panel">
        <div className="vm-table-wrap">
          <table className="vm-table">
            <thead>
              <tr>
                <th>Đối tượng đối soát</th>
                <th className="num">Tổng đơn</th>
                <th className="num">Đã giao</th>
                <th className="num">COD đã thu chờ nộp</th>
                <th className="num">COD đang đi giao</th>
                <th className="num">Cước tiền mặt</th>
                <th className="num">Cước công nợ</th>
                <th>Kiểm soát hạn mức</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const over = r.codCollected > r.limit;
                return (
                  <tr key={r.code}>
                    <td>
                      <div className="vm-cell-strong">{r.name}</div>
                      <div className="vm-cell-muted">{r.sub}</div>
                    </td>
                    <td className="num">{r.totalOrders}</td>
                    <td className="num">{r.deliveredOrders}</td>
                    <td className="num"><b>{formatCurrency(r.codCollected)}</b></td>
                    <td className="num">{formatCurrency(r.codPending)}</td>
                    <td className="num">{formatCurrency(r.feeCash)}</td>
                    <td className="num">{formatCurrency(r.feeDebt)}</td>
                    <td>
                      {over ? (
                        <span className="vm-badge vm-badge--red">Vượt hạn mức ({formatCurrency(r.limit)})</span>
                      ) : (
                        <span className="vm-badge vm-badge--green">An toàn</span>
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
  );
}
