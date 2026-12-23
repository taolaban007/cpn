import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownUp,
  Barcode,
  CheckCircle2,
  Columns3,
  Download,
  Eye,
  HelpCircle,
  Package,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';

import { useInboundScanMutation } from '../../../../features/scans/scans.api';
import { getErrorMessage } from '../../../../services/api/errors';
import { useAuthStore } from '../../../../store/authStore';
import { createIdempotencyKey } from '../../../../utils/idempotency';
import { formatDateTime } from '../../../../utils/format';
import { CopyableShipmentCode } from '../../../shared/CopyableShipmentCode';
import { InventoryDetailDrawer } from './InventoryDetailDrawer';
import {
  exportInventoryRowsExcelCsv,
  formatAgingTierLabel,
  formatDurationDetailedVi,
  formatVnd,
  normalizeCode,
  parseMultipleShipmentCodes,
  type AgingTier,
  type InventoryAuditRow,
  type InventoryFilter,
} from './inventoryMonitorHelpers';
import { useInventoryMonitorData } from './useInventoryMonitorData';
import './OpsMetricsInventoryMonitorPage.css';

type InventoryTab = 'inventory' | 'physical_audit' | 'movements' | 'anomalies' | 'audit_logs';
type TableDensity = 'comfortable' | 'compact';
type SortField = 'age_desc' | 'age_asc' | 'code_asc' | 'updated_desc';

interface ScannedAuditEntry {
  code: string;
  scannedAt: string;
  result: 'MATCHED' | 'SURPLUS' | 'DUPLICATE' | 'WRONG_HUB';
  note: string;
  syncedToServer: boolean;
}

const DEFAULT_COLUMNS = {
  code: true,
  parcelInfo: true,
  location: true,
  currentAge: true,
  accumulatedAge: true,
  ioCount: true,
  reason: true,
  responsible: true,
  auditStatus: true,
  cod: false,
  createdAt: false,
  receiver: false,
};

type ColumnKey = keyof typeof DEFAULT_COLUMNS;

const COLUMN_LABELS: Record<ColumnKey, string> = {
  code: 'Mã vận đơn',
  parcelInfo: 'Thông tin hàng',
  location: 'Vị trí hiện tại',
  currentAge: 'Tồn hiện tại',
  accumulatedAge: 'Tồn lũy kế',
  ioCount: 'Xuất / Nhập',
  reason: 'Lý do nhập gần nhất',
  responsible: 'Người phụ trách',
  auditStatus: 'Kiểm kê',
  cod: 'Thu hộ COD',
  createdAt: 'Ngày tạo đơn',
  receiver: 'Người nhận',
};

export function OpsMetricsInventoryMonitorPage(): React.JSX.Element {
  const session = useAuthStore((state) => state.session);
  const accessToken = session?.tokens.accessToken ?? null;
  const {
    inventoryDate,
    setInventoryDate,
    hubFilter,
    setHubFilter,
    auditStatusFilter,
    setAuditStatusFilter,
    agingTierFilter,
    setAgingTierFilter,
    courierFilter,
    setCourierFilter,
    actorFilter,
    setActorFilter,
    keyword,
    setKeyword,
    pageSize,
    setPageSize,
    responsibleRows,
    courierHubGroups,
    hubOptions,
    distinctActors,
    problemByShipment,
    isLoading,
    loadError,
    refetchAll,
    stats: { totalInventoryCount, scannedTodayCount, missingScanCount, over72hCount, auditCompliancePercent },
  } = useInventoryMonitorData({ session });

  const inboundMutation = useInboundScanMutation(accessToken);

  const [activeTab, setActiveTab] = useState<InventoryTab>('inventory');
  const [density, setDensity] = useState<TableDensity>('comfortable');
  const [sortBy, setSortBy] = useState<SortField>('age_desc');
  const [selectedCodes, setSelectedCodes] = useState<string[]>([]);
  const [inspectedRow, setInspectedRow] = useState<InventoryAuditRow | null>(null);
  const [isAdvancedFilterOpen, setIsAdvancedFilterOpen] = useState(false);
  const [isColumnPickerOpen, setIsColumnPickerOpen] = useState(false);
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date>(() => new Date());

  // Advanced filter states
  const [codFilter, setCodFilter] = useState<'ALL' | 'COD' | 'NO_COD'>('ALL');
  const [reentryOnly, setReentryOnly] = useState(false);
  const [multiCodesRaw, setMultiCodesRaw] = useState('');
  const [currentPage, setCurrentPage] = useState(1);

  // Column visibility persisted per user
  const colStorageKey = `vm_inv_cols_${session?.user.username || 'ops'}`;
  const [visibleCols, setVisibleCols] = useState<Record<ColumnKey, boolean>>(() => {
    try {
      const saved = localStorage.getItem(colStorageKey);
      if (saved) return { ...DEFAULT_COLUMNS, ...JSON.parse(saved) };
    } catch {
      // ignore
    }
    return DEFAULT_COLUMNS;
  });

  useEffect(() => {
    try {
      localStorage.setItem(colStorageKey, JSON.stringify(visibleCols));
    } catch {
      // ignore
    }
  }, [colStorageKey, visibleCols]);

  // Physical audit session state
  const [sessionStatus, setSessionStatus] = useState<'NOT_STARTED' | 'IN_PROGRESS' | 'CLOSED'>('NOT_STARTED');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [batchPasteInput, setBatchPasteInput] = useState('');
  const [scanEntries, setScanEntries] = useState<ScannedAuditEntry[]>([]);
  const [scanFeedback, setScanFeedback] = useState<{ type: 'ok' | 'warn'; text: string } | null>(null);
  const barcodeRef = useRef<HTMLInputElement>(null);

  const reentryRows = useMemo(
    () =>
      responsibleRows.filter((row) => {
        const problem = problemByShipment.get(normalizeCode(row.shipment.shipmentCode));
        return Boolean(problem) || row.status === 'DELIVERY_FAILED' || row.status.startsWith('RETURN');
      }),
    [problemByShipment, responsibleRows],
  );

  const totalWeightKg = useMemo(
    () =>
      Number(
        responsibleRows.reduce((sum, r) => sum + Number(r.shipment.weightKg ?? 0.5), 0).toFixed(1),
      ),
    [responsibleRows],
  );

  const maxAgeHours = useMemo(() => {
    let max = 0;
    for (const r of responsibleRows) {
      if ((r.cumulativeAgeHours ?? 0) > max) max = r.cumulativeAgeHours ?? 0;
    }
    return max;
  }, [responsibleRows]);

  const parsedMultiCodes = useMemo(() => parseMultipleShipmentCodes(multiCodesRaw), [multiCodesRaw]);

  const filteredRows = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    const list = responsibleRows.filter((row) => {
      const codeUpper = normalizeCode(row.shipment.shipmentCode);
      const problem = problemByShipment.get(codeUpper) ?? null;

      if (parsedMultiCodes.length > 0 && !parsedMultiCodes.includes(codeUpper)) {
        return false;
      }

      if (kw) {
        const hay = [
          row.shipment.shipmentCode,
          row.hubCode,
          row.customerName,
          row.shipment.senderName,
          row.shipment.senderPhone,
          row.shipment.receiverName,
          row.shipment.receiverPhone,
          row.lastActor.actorName,
          row.lastActor.actorId,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(kw)) return false;
      }

      if (auditStatusFilter === 'MISSING_SCAN' && row.auditStatus !== 'MISSING_SCAN') return false;
      if (auditStatusFilter === 'SCANNED_TODAY' && row.auditStatus !== 'SCANNED_TODAY') return false;
      if (auditStatusFilter === 'COURIER_PROBLEM' && !problem) return false;
      if (agingTierFilter !== 'ALL' && row.agingTier !== agingTierFilter) return false;
      if (courierFilter !== 'ALL' && row.lastActor.actorId !== courierFilter && problem?.courierId !== courierFilter) {
        return false;
      }
      if (actorFilter !== 'ALL' && row.lastActor.actorId !== actorFilter) return false;
      if (codFilter === 'COD' && !(Number(row.shipment.codAmount ?? 0) > 0)) return false;
      if (codFilter === 'NO_COD' && Number(row.shipment.codAmount ?? 0) > 0) return false;
      if (reentryOnly && !problem && row.status !== 'DELIVERY_FAILED' && !row.status.startsWith('RETURN')) {
        return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'age_asc') return (a.cumulativeAgeHours ?? 0) - (b.cumulativeAgeHours ?? 0);
      if (sortBy === 'code_asc') return a.shipment.shipmentCode.localeCompare(b.shipment.shipmentCode);
      if (sortBy === 'updated_desc') {
        return new Date(b.shipment.updatedAt || 0).getTime() - new Date(a.shipment.updatedAt || 0).getTime();
      }
      return (b.cumulativeAgeHours ?? 0) - (a.cumulativeAgeHours ?? 0);
    });
  }, [
    actorFilter,
    agingTierFilter,
    auditStatusFilter,
    codFilter,
    courierFilter,
    keyword,
    parsedMultiCodes,
    problemByShipment,
    reentryOnly,
    responsibleRows,
    sortBy,
  ]);

  useEffect(() => {
    setCurrentPage(1);
  }, [filteredRows.length, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedList = useMemo(
    () => filteredRows.slice((safePage - 1) * pageSize, safePage * pageSize),
    [filteredRows, pageSize, safePage],
  );

  const handleRefresh = async () => {
    await refetchAll();
    setLastUpdatedAt(new Date());
  };

  const handleResetFilters = () => {
    setKeyword('');
    setHubFilter('ALL');
    setAuditStatusFilter('ALL');
    setAgingTierFilter('ALL');
    setCourierFilter('ALL');
    setActorFilter('ALL');
    setCodFilter('ALL');
    setReentryOnly(false);
    setMultiCodesRaw('');
  };

  const handleStartInventorySession = () => {
    setActiveTab('physical_audit');
    setSessionStatus('IN_PROGRESS');
    setTimeout(() => barcodeRef.current?.focus(), 100);
  };

  const processBarcodeScan = async (rawCode: string, syncToServer = false) => {
    const code = normalizeCode(rawCode);
    if (!code) return;
    if (sessionStatus === 'NOT_STARTED') setSessionStatus('IN_PROGRESS');

    const already = scanEntries.some((s) => s.code === code);
    if (already) {
      setScanEntries((prev) => [
        { code, scannedAt: new Date().toISOString(), result: 'DUPLICATE', note: 'Quét trùng trong phiên', syncedToServer: false },
        ...prev,
      ]);
      setScanFeedback({ type: 'warn', text: `Mã ${code} đã được quét trước đó trong phiên.` });
      return;
    }

    const matched = responsibleRows.find((r) => normalizeCode(r.shipment.shipmentCode) === code);
    let result: ScannedAuditEntry['result'] = 'SURPLUS';
    let note = 'Kiểm thừa (không nằm trong danh sách tồn kho tại bưu cục)';
    if (matched) {
      if (hubFilter !== 'ALL' && matched.hubCode !== hubFilter) {
        result = 'WRONG_HUB';
        note = `Sai bưu cục (đơn thuộc ${matched.hubCode})`;
      } else {
        result = 'MATCHED';
        note = `Đúng tồn kho tại ${matched.hubCode}`;
      }
    }

    let synced = false;
    if (syncToServer && matched) {
      try {
        await inboundMutation.mutateAsync({
          shipmentCode: code,
          locationCode: hubFilter !== 'ALL' ? hubFilter : matched.hubCode,
          note: `Kiểm kê thực tế ngày ${inventoryDate}`,
          idempotencyKey: createIdempotencyKey('inv_scan'),
        });
        synced = true;
      } catch {
        synced = false;
      }
    }

    setScanEntries((prev) => [
      { code, scannedAt: new Date().toISOString(), result, note, syncedToServer: synced },
      ...prev,
    ]);
    setScanFeedback({
      type: result === 'MATCHED' ? 'ok' : 'warn',
      text: `${code}: ${note}`,
    });
  };

  const matchedScannedCount = useMemo(
    () => new Set(scanEntries.filter((e) => e.result === 'MATCHED').map((e) => e.code)).size,
    [scanEntries],
  );
  const surplusScannedCount = useMemo(
    () => scanEntries.filter((e) => e.result === 'SURPLUS' || e.result === 'WRONG_HUB').length,
    [scanEntries],
  );

  const hasActiveFilters =
    Boolean(keyword.trim()) ||
    hubFilter !== 'ALL' ||
    auditStatusFilter !== 'ALL' ||
    agingTierFilter !== 'ALL' ||
    courierFilter !== 'ALL' ||
    actorFilter !== 'ALL' ||
    codFilter !== 'ALL' ||
    reentryOnly ||
    parsedMultiCodes.length > 0;

  return (
    <section className="inv-page">
      {/* 1. PAGE HEADER */}
      <header className="inv-header">
        <div>
          <h1 className="inv-title">Kiểm kê kho</h1>
          <p className="inv-subtitle">
            Cập nhật lúc {formatDateTime(lastUpdatedAt.toISOString())} • Phạm vi:{' '}
            <strong>{hubFilter === 'ALL' ? 'Toàn hệ thống được cấp quyền' : hubFilter}</strong>
          </p>
        </div>

        <div className="inv-header__actions">
          <select
            className="inv-select"
            value={hubFilter}
            onChange={(e) => setHubFilter(e.target.value)}
            aria-label="Chọn bưu cục"
          >
            <option value="ALL">Tất cả bưu cục</option>
            {hubOptions.map((hub) => (
              <option key={hub} value={hub}>
                {hub}
              </option>
            ))}
          </select>

          <input
            type="date"
            className="inv-input"
            value={inventoryDate}
            onChange={(e) => setInventoryDate(e.target.value)}
            aria-label="Ngày kiểm kê"
          />

          <button type="button" className="inv-btn-secondary" onClick={() => void handleRefresh()}>
            <RefreshCw size={15} />
            <span>Làm mới</span>
          </button>

          <button
            type="button"
            className="inv-btn-secondary"
            onClick={() =>
              exportInventoryRowsExcelCsv(
                filteredRows,
                hubFilter === 'ALL' ? 'TAT_CA_HUB' : hubFilter,
                inventoryDate,
              )
            }
          >
            <Download size={15} />
            <span>Xuất Excel</span>
          </button>

          <button
            type="button"
            className="inv-btn-ghost"
            onClick={() => setIsGuideOpen(true)}
            title="Hướng dẫn nghiệp vụ kiểm kê"
          >
            <HelpCircle size={17} />
          </button>

          <button type="button" className="inv-btn-primary" onClick={handleStartInventorySession}>
            <Barcode size={16} />
            <span>Bắt đầu kiểm kê</span>
          </button>
        </div>
      </header>

      {loadError ? (
        <div className="inv-alert inv-alert--error">
          Không tải được dữ liệu kiểm kê: {getErrorMessage(loadError)}
        </div>
      ) : null}

      {/* 2. 4 KPI CARDS */}
      <div className="inv-kpi-grid">
        <button
          type="button"
          className={`inv-kpi-card ${auditStatusFilter === 'ALL' && agingTierFilter === 'ALL' && !reentryOnly ? 'inv-kpi-card--active' : ''}`}
          onClick={() => {
            handleResetFilters();
            setActiveTab('inventory');
          }}
        >
          <span className="inv-kpi-card__label">Tổng hàng tồn</span>
          <strong className="inv-kpi-card__value">{totalInventoryCount}</strong>
          <span className="inv-kpi-card__meta">Tổng trọng lượng: {totalWeightKg} kg</span>
        </button>

        <button
          type="button"
          className={`inv-kpi-card ${agingTierFilter === 'OVER_72H' ? 'inv-kpi-card--active' : ''}`}
          onClick={() => {
            setAgingTierFilter((prev) => (prev === 'OVER_72H' ? 'ALL' : 'OVER_72H'));
            setActiveTab('inventory');
          }}
        >
          <span className="inv-kpi-card__label">Tồn quá hạn (&gt;72h)</span>
          <strong className="inv-kpi-card__value inv-kpi-card__value--error">{over72hCount}</strong>
          <span className="inv-kpi-card__meta">
            {totalInventoryCount > 0 ? Math.round((over72hCount / totalInventoryCount) * 100) : 0}% tổng tồn • Lâu nhất:{' '}
            {formatDurationDetailedVi(maxAgeHours)}
          </span>
        </button>

        <button
          type="button"
          className={`inv-kpi-card ${reentryOnly ? 'inv-kpi-card--active' : ''}`}
          onClick={() => {
            setReentryOnly((prev) => !prev);
            setActiveTab('inventory');
          }}
        >
          <span className="inv-kpi-card__label">Nhập kho lại / Quay kho</span>
          <strong className="inv-kpi-card__value inv-kpi-card__value--warning">{reentryRows.length}</strong>
          <span className="inv-kpi-card__meta">Đơn giao thất bại / nhập lại cần xử lý</span>
        </button>

        <button
          type="button"
          className={`inv-kpi-card ${auditStatusFilter === 'MISSING_SCAN' ? 'inv-kpi-card--active' : ''}`}
          onClick={() => {
            setAuditStatusFilter((prev) => (prev === 'MISSING_SCAN' ? 'ALL' : 'MISSING_SCAN'));
            setActiveTab('inventory');
          }}
        >
          <span className="inv-kpi-card__label">Chưa kiểm kê</span>
          <strong className="inv-kpi-card__value">{missingScanCount}</strong>
          <div className="inv-kpi-progress">
            <div className="inv-kpi-progress__bar" style={{ width: `${auditCompliancePercent}%` }} />
          </div>
          <span className="inv-kpi-card__meta">
            Đã kiểm: {scannedTodayCount}/{totalInventoryCount} ({auditCompliancePercent}%)
          </span>
        </button>
      </div>

      {/* 3. 5 BUSINESS TABS */}
      <nav className="inv-tabs" aria-label="Phân hệ kiểm kê">
        {[
          { id: 'inventory', label: `Hàng tồn kho (${filteredRows.length})` },
          { id: 'physical_audit', label: 'Kiểm kê thực tế' },
          { id: 'movements', label: 'Lịch sử xuất nhập' },
          { id: 'anomalies', label: `Bất thường & Chênh lệch (${reentryRows.length})` },
          { id: 'audit_logs', label: 'Nhật ký thao tác' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            className={`inv-tab ${activeTab === tab.id ? 'inv-tab--active' : ''}`}
            onClick={() => setActiveTab(tab.id as InventoryTab)}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {/* TAB 1: HÀNG TỒN KHO */}
      {activeTab === 'inventory' && (
        <div className="inv-tab-content">
          {/* 1-ROW QUICK FILTER BAR */}
          <div className="inv-filter-bar">
            <div className="inv-filter-bar__row">
              <div className="inv-search-wrap">
                <Search size={15} className="inv-search-icon" />
                <input
                  type="text"
                  className="inv-search-input"
                  placeholder="Tìm mã vận đơn, SĐT, người gửi/nhận, nhân viên..."
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                />
              </div>

              <select
                className="inv-select"
                value={agingTierFilter}
                onChange={(e) => setAgingTierFilter(e.target.value as AgingTier)}
              >
                <option value="ALL">Mọi thời gian tồn</option>
                <option value="UNDER_24H">Dưới 24 giờ (Bình thường)</option>
                <option value="24H_TO_48H">24 – 48 giờ (Theo dõi)</option>
                <option value="48H_TO_72H">48 – 72 giờ (Cảnh báo)</option>
                <option value="OVER_72H">Trên 72 giờ (Quá hạn)</option>
              </select>

              <select
                className="inv-select"
                value={auditStatusFilter}
                onChange={(e) => setAuditStatusFilter(e.target.value as InventoryFilter)}
              >
                <option value="ALL">Tất cả kiểm kê</option>
                <option value="MISSING_SCAN">Chưa quét kiểm kê</option>
                <option value="SCANNED_TODAY">Đã kiểm kê hôm nay</option>
                <option value="COURIER_PROBLEM">Cần bưu tá hoàn kho</option>
              </select>

              <button
                type="button"
                className="inv-btn-secondary"
                onClick={() => setIsAdvancedFilterOpen(true)}
              >
                <SlidersHorizontal size={15} />
                <span>Bộ lọc nâng cao</span>
              </button>

              {hasActiveFilters ? (
                <button type="button" className="inv-btn-ghost" onClick={handleResetFilters}>
                  <RotateCcw size={14} />
                  <span>Đặt lại</span>
                </button>
              ) : null}
            </div>

            {hasActiveFilters ? (
              <div className="inv-filter-chips">
                {agingTierFilter !== 'ALL' ? (
                  <span className="inv-chip">
                    {formatAgingTierLabel(agingTierFilter)}
                    <button type="button" onClick={() => setAgingTierFilter('ALL')}>
                      <X size={12} />
                    </button>
                  </span>
                ) : null}
                {auditStatusFilter !== 'ALL' ? (
                  <span className="inv-chip">
                    {auditStatusFilter === 'MISSING_SCAN'
                      ? 'Chưa kiểm kê'
                      : auditStatusFilter === 'SCANNED_TODAY'
                      ? 'Đã kiểm kê'
                      : 'Cần hoàn kho'}
                    <button type="button" onClick={() => setAuditStatusFilter('ALL')}>
                      <X size={12} />
                    </button>
                  </span>
                ) : null}
                {reentryOnly ? (
                  <span className="inv-chip">
                    Nhập kho lại
                    <button type="button" onClick={() => setReentryOnly(false)}>
                      <X size={12} />
                    </button>
                  </span>
                ) : null}
                {parsedMultiCodes.length > 0 ? (
                  <span className="inv-chip">
                    {parsedMultiCodes.length} mã vận đơn
                    <button type="button" onClick={() => setMultiCodesRaw('')}>
                      <X size={12} />
                    </button>
                  </span>
                ) : null}
              </div>
            ) : null}
          </div>

          {/* TABLE TOOLBAR */}
          <div className="inv-table-toolbar">
            <div className="inv-table-toolbar__left">
              {selectedCodes.length > 0 ? (
                <span className="inv-selection-pill">
                  Đã chọn {selectedCodes.length} vận đơn •{' '}
                  <button type="button" onClick={() => setSelectedCodes([])}>
                    Bỏ chọn
                  </button>
                </span>
              ) : (
                <span className="inv-muted-text">
                  {isLoading ? 'Đang tải dữ liệu...' : `Tổng ${filteredRows.length} vận đơn tồn`}
                </span>
              )}
            </div>

            <div className="inv-table-toolbar__right">
              <button
                type="button"
                className="inv-btn-secondary inv-btn-sm"
                onClick={() =>
                  setSortBy((prev) => (prev === 'age_desc' ? 'age_asc' : 'age_desc'))
                }
              >
                <ArrowDownUp size={14} />
                <span>{sortBy === 'age_desc' ? 'Tồn lâu nhất' : 'Mới nhập nhất'}</span>
              </button>

              <div className="inv-density-group" role="group" aria-label="Mật độ bảng">
                <button
                  type="button"
                  className={density === 'comfortable' ? 'is-active' : ''}
                  onClick={() => setDensity('comfortable')}
                >
                  Thoáng
                </button>
                <button
                  type="button"
                  className={density === 'compact' ? 'is-active' : ''}
                  onClick={() => setDensity('compact')}
                >
                  Gọn
                </button>
              </div>

              <div className="inv-col-picker-wrap">
                <button
                  type="button"
                  className="inv-btn-secondary inv-btn-sm"
                  onClick={() => setIsColumnPickerOpen((prev) => !prev)}
                >
                  <Columns3 size={14} />
                  <span>Cột</span>
                </button>

                {isColumnPickerOpen ? (
                  <div className="inv-col-picker-menu">
                    <div className="inv-col-picker-menu__head">
                      <strong>Tùy chỉnh cột</strong>
                      <button
                        type="button"
                        onClick={() => setVisibleCols(DEFAULT_COLUMNS)}
                      >
                        Mặc định
                      </button>
                    </div>
                    {(Object.keys(COLUMN_LABELS) as ColumnKey[]).map((key) => (
                      <label key={key} className="inv-col-picker-item">
                        <input
                          type="checkbox"
                          checked={visibleCols[key]}
                          disabled={key === 'code'}
                          onChange={(e) =>
                            setVisibleCols((prev) => ({ ...prev, [key]: e.target.checked }))
                          }
                        />
                        <span>{COLUMN_LABELS[key]}</span>
                      </label>
                    ))}
                  </div>
                ) : null}
              </div>
            </div>
          </div>

          {/* DATA TABLE */}
          <div className="inv-table-shell">
            <table className={`inv-table ${density === 'compact' ? 'inv-table--compact' : ''}`}>
              <thead>
                <tr>
                  <th className="inv-col-check">
                    <input
                      type="checkbox"
                      checked={
                        paginatedList.length > 0 &&
                        paginatedList.every((r) => selectedCodes.includes(r.shipment.shipmentCode))
                      }
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedCodes(paginatedList.map((r) => r.shipment.shipmentCode));
                        } else {
                          setSelectedCodes([]);
                        }
                      }}
                    />
                  </th>
                  {visibleCols.code && <th className="inv-sticky-col">Mã vận đơn</th>}
                  {visibleCols.parcelInfo && <th>Thông tin hàng</th>}
                  {visibleCols.location && <th>Vị trí hiện tại</th>}
                  {visibleCols.currentAge && <th>Tồn hiện tại</th>}
                  {visibleCols.accumulatedAge && <th>Tồn lũy kế</th>}
                  {visibleCols.ioCount && <th>Trạng thái</th>}
                  {visibleCols.reason && <th>Lý do nhập gần nhất</th>}
                  {visibleCols.responsible && <th>Người phụ trách</th>}
                  {visibleCols.auditStatus && <th>Kiểm kê</th>}
                  {visibleCols.cod && <th>Thu hộ COD</th>}
                  {visibleCols.createdAt && <th>Ngày tạo</th>}
                  {visibleCols.receiver && <th>Người nhận</th>}
                  <th className="inv-col-actions">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {paginatedList.length === 0 ? (
                  <tr>
                    <td colSpan={12} className="inv-table-empty">
                      Không có vận đơn tồn kho phù hợp bộ lọc hiện tại.
                    </td>
                  </tr>
                ) : (
                  paginatedList.map((row) => {
                    const code = row.shipment.shipmentCode;
                    const isSelected = selectedCodes.includes(code);
                    const problem = problemByShipment.get(normalizeCode(code)) ?? null;
                    return (
                      <tr
                        key={code}
                        className={`inv-table-row ${isSelected ? 'inv-table-row--selected' : ''}`}
                        onClick={() => setInspectedRow(row)}
                      >
                        <td
                          className="inv-col-check"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={(e) => {
                              setSelectedCodes((prev) =>
                                e.target.checked ? [...prev, code] : prev.filter((c) => c !== code),
                              );
                            }}
                          />
                        </td>

                        {visibleCols.code && (
                          <td className="inv-sticky-col" onClick={() => setInspectedRow(row)}>
                            <div className="inv-code-cell" onClick={(e) => e.stopPropagation()}>
                              <button
                                type="button"
                                className="inv-code-link"
                                onClick={() => setInspectedRow(row)}
                              >
                                {code}
                              </button>
                            </div>
                          </td>
                        )}

                        {visibleCols.parcelInfo && (
                          <td>
                            <div className="inv-cell-main">{row.shipment.serviceType || 'Tiêu chuẩn'}</div>
                            <div className="inv-cell-sub">{row.shipment.weightKg ?? 0.5} kg</div>
                          </td>
                        )}

                        {visibleCols.location && (
                          <td>
                            <div className="inv-cell-main">{row.hubCode}</div>
                            <div className="inv-cell-sub">{row.shipment.currentLocation || 'Kho lưu trữ'}</div>
                          </td>
                        )}

                        {visibleCols.currentAge && (
                          <td>
                            <span
                              className={`inv-age-text ${
                                (row.lastUpdateAgeHours ?? 0) >= 72
                                  ? 'is-error'
                                  : (row.lastUpdateAgeHours ?? 0) >= 48
                                  ? 'is-warn'
                                  : ''
                              }`}
                            >
                              {formatDurationDetailedVi(row.lastUpdateAgeHours)}
                            </span>
                          </td>
                        )}

                        {visibleCols.accumulatedAge && (
                          <td>
                            <span
                              className={`inv-age-text ${
                                row.agingTier === 'OVER_72H'
                                  ? 'is-error'
                                  : row.agingTier === '48H_TO_72H'
                                  ? 'is-warn'
                                  : ''
                              }`}
                            >
                              {formatDurationDetailedVi(row.cumulativeAgeHours)}
                            </span>
                          </td>
                        )}

                        {visibleCols.ioCount && (
                          <td>
                            <span className="inv-badge inv-badge--neutral">{row.statusLabel}</span>
                          </td>
                        )}

                        {visibleCols.reason && (
                          <td>
                            <div className="inv-cell-main inv-truncate" title={problem?.issueLabel || row.lastActor.lastActionTitle}>
                              {problem?.issueLabel || row.lastActor.lastActionTitle}
                            </div>
                          </td>
                        )}

                        {visibleCols.responsible && (
                          <td>
                            <div className="inv-cell-main">{row.lastActor.actorName}</div>
                            <div className="inv-cell-sub">{row.lastActor.partyTypeLabel}</div>
                          </td>
                        )}

                        {visibleCols.auditStatus && (
                          <td>
                            {row.auditStatus === 'SCANNED_TODAY' ? (
                              <span className="inv-badge inv-badge--success">Đã kiểm</span>
                            ) : (
                              <span className="inv-badge inv-badge--warning">Chưa kiểm</span>
                            )}
                          </td>
                        )}

                        {visibleCols.cod && <td>{formatVnd(row.shipment.codAmount ?? 0)}</td>}
                        {visibleCols.createdAt && (
                          <td>{row.shipment.createdAt ? formatDateTime(row.shipment.createdAt) : '---'}</td>
                        )}
                        {visibleCols.receiver && (
                          <td>
                            <div className="inv-cell-main">{row.customerName}</div>
                            <div className="inv-cell-sub">{row.receiverPhone || '---'}</div>
                          </td>
                        )}

                        <td className="inv-col-actions" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            className="inv-btn-secondary inv-btn-sm"
                            onClick={() => setInspectedRow(row)}
                          >
                            <Eye size={14} />
                            <span>Chi tiết</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* BOTTOM PAGINATION */}
          <div className="inv-pagination">
            <span>
              Hiển thị{' '}
              <strong>
                {filteredRows.length > 0 ? (safePage - 1) * pageSize + 1 : 0}–
                {Math.min(safePage * pageSize, filteredRows.length)}
              </strong>{' '}
              trong <strong>{filteredRows.length}</strong> vận đơn
            </span>

            <div className="inv-pagination__controls">
              <select
                className="inv-select inv-select--sm"
                value={pageSize}
                onChange={(e) => setPageSize(Number(e.target.value))}
              >
                {[10, 20, 50, 100].map((size) => (
                  <option key={size} value={size}>
                    {size} dòng/trang
                  </option>
                ))}
              </select>

              <button
                type="button"
                className="inv-btn-secondary inv-btn-sm"
                disabled={safePage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              >
                Trước
              </button>
              <span className="inv-pagination__page">
                Trang {safePage} / {totalPages}
              </span>
              <button
                type="button"
                className="inv-btn-secondary inv-btn-sm"
                disabled={safePage >= totalPages}
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              >
                Sau
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: KIỂM KÊ THỰC TẾ */}
      {activeTab === 'physical_audit' && (
        <div className="inv-tab-content">
          {/* Compact Session Status Bar */}
          <div className="inv-session-bar">
            <div className="inv-session-bar__stats">
              <span>
                Trạng thái:{' '}
                <strong>
                  {sessionStatus === 'CLOSED'
                    ? 'Đã chốt ca'
                    : sessionStatus === 'IN_PROGRESS'
                    ? 'Đang kiểm kê'
                    : 'Chưa bắt đầu'}
                </strong>
              </span>
              <span>Tổng tồn cần kiểm: <strong>{totalInventoryCount}</strong></span>
              <span>Đã quét phiên này: <strong>{matchedScannedCount}</strong></span>
              <span>Chưa quét: <strong>{Math.max(0, totalInventoryCount - matchedScannedCount)}</strong></span>
              <span>Thừa / Sai hub: <strong>{surplusScannedCount}</strong></span>
            </div>
            <div className="inv-session-bar__actions">
              {sessionStatus === 'CLOSED' ? (
                <button
                  type="button"
                  className="inv-btn-secondary inv-btn-sm"
                  onClick={() => setSessionStatus('IN_PROGRESS')}
                >
                  Mở lại phiên
                </button>
              ) : (
                <button
                  type="button"
                  className="inv-btn-primary inv-btn-sm"
                  onClick={() => setSessionStatus('CLOSED')}
                >
                  Chốt ca kiểm kê
                </button>
              )}
            </div>
          </div>

          <div className="inv-scan-workspace">
            <div className="inv-card">
              <h3>Quét mã vạch kiểm kê (PDA / Máy quét)</h3>
              <form
                className="inv-scan-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  void processBarcodeScan(barcodeInput, true);
                  setBarcodeInput('');
                  barcodeRef.current?.focus();
                }}
              >
                <input
                  ref={barcodeRef}
                  type="text"
                  className="inv-scan-input"
                  placeholder="Quét hoặc nhập mã vận đơn rồi nhấn Enter..."
                  value={barcodeInput}
                  onChange={(e) => setBarcodeInput(e.target.value)}
                  disabled={sessionStatus === 'CLOSED'}
                />
                <button
                  type="submit"
                  className="inv-btn-primary"
                  disabled={sessionStatus === 'CLOSED' || !barcodeInput.trim()}
                >
                  Xác nhận quét
                </button>
              </form>

              {scanFeedback ? (
                <div className={`inv-alert ${scanFeedback.type === 'ok' ? 'inv-alert--ok' : 'inv-alert--warn'}`}>
                  {scanFeedback.text}
                </div>
              ) : null}

              <div className="inv-batch-scan">
                <label>Hoặc dán nhiều mã vận đơn để đối chiếu hàng loạt:</label>
                <div className="inv-batch-scan__row">
                  <textarea
                    rows={3}
                    placeholder="Mỗi mã một dòng hoặc cách nhau bởi dấu phẩy..."
                    value={batchPasteInput}
                    onChange={(e) => setBatchPasteInput(e.target.value)}
                    disabled={sessionStatus === 'CLOSED'}
                  />
                  <button
                    type="button"
                    className="inv-btn-secondary"
                    disabled={sessionStatus === 'CLOSED' || !batchPasteInput.trim()}
                    onClick={() => {
                      const codes = parseMultipleShipmentCodes(batchPasteInput);
                      for (const c of codes) {
                        void processBarcodeScan(c, false);
                      }
                      setBatchPasteInput('');
                    }}
                  >
                    Đối chiếu ({parseMultipleShipmentCodes(batchPasteInput).length} mã)
                  </button>
                </div>
              </div>
            </div>

            <div className="inv-card">
              <h3>Kết quả quét trong phiên ({scanEntries.length})</h3>
              {scanEntries.length === 0 ? (
                <div className="inv-empty-state">Chưa có lượt quét nào trong phiên kiểm kê này.</div>
              ) : (
                <table className="inv-subtable">
                  <thead>
                    <tr>
                      <th>Mã vận đơn</th>
                      <th>Thời gian quét</th>
                      <th>Kết quả đối chiếu</th>
                      <th>Ghi chú</th>
                    </tr>
                  </thead>
                  <tbody>
                    {scanEntries.map((entry, i) => (
                      <tr key={`${entry.code}-${i}`}>
                        <td><strong>{entry.code}</strong></td>
                        <td>{formatDateTime(entry.scannedAt)}</td>
                        <td>
                          <span
                            className={`inv-badge ${
                              entry.result === 'MATCHED'
                                ? 'inv-badge--success'
                                : entry.result === 'DUPLICATE'
                                ? 'inv-badge--warning'
                                : 'inv-badge--error'
                            }`}
                          >
                            {entry.result === 'MATCHED'
                              ? 'Đúng tồn'
                              : entry.result === 'DUPLICATE'
                              ? 'Quét trùng'
                              : entry.result === 'WRONG_HUB'
                              ? 'Sai bưu cục'
                              : 'Kiểm thừa'}
                          </span>
                        </td>
                        <td>{entry.note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: LỊCH SỬ XUẤT NHẬP */}
      {activeTab === 'movements' && (
        <div className="inv-tab-content">
          <div className="inv-card">
            <h3>Tổng hợp trạng thái xuất nhập kho gần nhất ({responsibleRows.length})</h3>
            <div className="inv-table-shell">
              <table className="inv-table inv-table--compact">
                <thead>
                  <tr>
                    <th>Mã vận đơn</th>
                    <th>Bưu cục</th>
                    <th>Nghiệp vụ gần nhất</th>
                    <th>Người thực hiện</th>
                    <th>Thời gian</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {responsibleRows.slice(0, 50).map((row) => (
                    <tr key={row.shipment.shipmentCode} onClick={() => setInspectedRow(row)} className="inv-table-row">
                      <td><strong>{row.shipment.shipmentCode}</strong></td>
                      <td>{row.hubCode}</td>
                      <td>{row.lastActor.lastActionTitle}</td>
                      <td>{row.lastActor.actorName} ({row.lastActor.actorId})</td>
                      <td>{row.lastActor.lastActionAt ? formatDateTime(row.lastActor.lastActionAt) : '---'}</td>
                      <td>
                        <button
                          type="button"
                          className="inv-btn-secondary inv-btn-sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            setInspectedRow(row);
                          }}
                        >
                          Xem hành trình
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: BẤT THƯỜNG & CHÊNH LỆCH */}
      {activeTab === 'anomalies' && (
        <div className="inv-tab-content">
          <div className="inv-card">
            <h3>Cảnh báo tồn quá hạn &amp; Bưu tá chưa hoàn kho ({reentryRows.length})</h3>
            <p className="inv-muted-text">
              Danh sách các vận đơn cần ưu tiên kiểm tra: tồn quá 72 giờ, giao thất bại chưa hoàn kho hoặc có chênh lệch.
            </p>
            <div className="inv-table-shell">
              <table className="inv-table inv-table--compact">
                <thead>
                  <tr>
                    <th>Mã vận đơn</th>
                    <th>Bưu cục</th>
                    <th>Vấn đề ghi nhận</th>
                    <th>Tuổi tồn lũy kế</th>
                    <th>Người giữ / Phụ trách</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {reentryRows.map((row) => {
                    const problem = problemByShipment.get(normalizeCode(row.shipment.shipmentCode));
                    return (
                      <tr key={row.shipment.shipmentCode} className="inv-table-row" onClick={() => setInspectedRow(row)}>
                        <td><strong>{row.shipment.shipmentCode}</strong></td>
                        <td>{row.hubCode}</td>
                        <td>
                          <span className="inv-badge inv-badge--warning">
                            {problem?.issueLabel || row.statusLabel}
                          </span>
                        </td>
                        <td>{formatDurationDetailedVi(row.cumulativeAgeHours)}</td>
                        <td>{row.lastActor.actorName} ({row.lastActor.actorId})</td>
                        <td>
                          <button
                            type="button"
                            className="inv-btn-secondary inv-btn-sm"
                            onClick={(e) => {
                              e.stopPropagation();
                              setInspectedRow(row);
                            }}
                          >
                            Kiểm tra
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          <div className="inv-card">
            <h3>Theo dõi trách nhiệm theo nhân viên ({courierHubGroups.length})</h3>
            <div className="inv-table-shell">
              <table className="inv-table inv-table--compact">
                <thead>
                  <tr>
                    <th>Nhân viên</th>
                    <th>SĐT</th>
                    <th>Đơn thiếu kiểm kê</th>
                    <th>Lượt phát</th>
                    <th>Thành công</th>
                    <th>Thất bại</th>
                    <th>Đã kiểm lại</th>
                    <th>Tồn lâu nhất</th>
                  </tr>
                </thead>
                <tbody>
                  {courierHubGroups.map((g) => (
                    <tr key={g.courierId}>
                      <td><strong>{g.courierName}</strong> ({g.courierId})</td>
                      <td>{g.phone || '---'}</td>
                      <td>{g.missingAuditCount}</td>
                      <td>{g.deliveryToday}</td>
                      <td>{g.deliverySuccessToday}</td>
                      <td>{g.deliveryFailedToday}</td>
                      <td>{g.checkedAfterReturn}</td>
                      <td>{g.oldestAgeHours ? formatDurationDetailedVi(g.oldestAgeHours) : '---'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* TAB 5: NHẬT KÝ THAO TÁC */}
      {activeTab === 'audit_logs' && (
        <div className="inv-tab-content">
          <div className="inv-card">
            <h3>Nhật ký thao tác kho gần nhất</h3>
            <p className="inv-muted-text">
              Chọn từng vận đơn ở tab Hàng tồn kho hoặc bấm xem chi tiết để xem chuỗi sự kiện đầy đủ từ lúc khởi tạo.
            </p>
            <div className="inv-table-shell">
              <table className="inv-table inv-table--compact">
                <thead>
                  <tr>
                    <th>Thời gian</th>
                    <th>Mã vận đơn</th>
                    <th>Bưu cục</th>
                    <th>Thao tác</th>
                    <th>Người thực hiện</th>
                    <th>Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {responsibleRows.slice(0, 40).map((row) => (
                    <tr key={row.shipment.shipmentCode} className="inv-table-row" onClick={() => setInspectedRow(row)}>
                      <td>{row.shipment.updatedAt ? formatDateTime(row.shipment.updatedAt) : '---'}</td>
                      <td><strong>{row.shipment.shipmentCode}</strong></td>
                      <td>{row.hubCode}</td>
                      <td>{row.lastActor.lastActionTitle}</td>
                      <td>{row.lastActor.actorName}</td>
                      <td><span className="inv-badge inv-badge--neutral">{row.statusLabel}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ADVANCED FILTER DRAWER */}
      {isAdvancedFilterOpen ? (
        <div className="inv-drawer-overlay" onClick={() => setIsAdvancedFilterOpen(false)}>
          <div className="inv-adv-drawer" onClick={(e) => e.stopPropagation()}>
            <header className="inv-drawer__header">
              <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>Bộ lọc nâng cao</h2>
              <button type="button" className="inv-icon-btn" onClick={() => setIsAdvancedFilterOpen(false)}>
                <X size={18} />
              </button>
            </header>
            <div className="inv-adv-drawer__body">
              <label className="inv-field">
                <span>Nhập nhiều mã vận đơn</span>
                <textarea
                  rows={4}
                  placeholder="Dán danh sách mã vận đơn (mỗi mã một dòng)..."
                  value={multiCodesRaw}
                  onChange={(e) => setMultiCodesRaw(e.target.value)}
                />
              </label>

              <label className="inv-field">
                <span>Nhân viên / Bưu tá phụ trách</span>
                <select value={courierFilter} onChange={(e) => setCourierFilter(e.target.value)}>
                  <option value="ALL">Tất cả bưu tá</option>
                  {distinctActors.couriers.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.id})
                    </option>
                  ))}
                </select>
              </label>

              <label className="inv-field">
                <span>Nhân viên kho thao tác cuối</span>
                <select value={actorFilter} onChange={(e) => setActorFilter(e.target.value)}>
                  <option value="ALL">Tất cả nhân viên</option>
                  {distinctActors.opsStaff.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.id})
                    </option>
                  ))}
                </select>
              </label>

              <label className="inv-field">
                <span>Loại đơn COD</span>
                <select value={codFilter} onChange={(e) => setCodFilter(e.target.value as 'ALL' | 'COD' | 'NO_COD')}>
                  <option value="ALL">Tất cả</option>
                  <option value="COD">Đơn có thu hộ COD</option>
                  <option value="NO_COD">Đơn không COD</option>
                </select>
              </label>

              <label className="inv-checkbox-field">
                <input
                  type="checkbox"
                  checked={reentryOnly}
                  onChange={(e) => setReentryOnly(e.target.checked)}
                />
                <span>Chỉ hiển thị đơn nhập kho lại / giao thất bại</span>
              </label>
            </div>
            <footer className="inv-adv-drawer__footer">
              <button
                type="button"
                className="inv-btn-secondary"
                onClick={() => {
                  handleResetFilters();
                  setIsAdvancedFilterOpen(false);
                }}
              >
                Đặt lại
              </button>
              <button
                type="button"
                className="inv-btn-primary"
                onClick={() => setIsAdvancedFilterOpen(false)}
              >
                Áp dụng
              </button>
            </footer>
          </div>
        </div>
      ) : null}

      {/* GUIDE MODAL */}
      {isGuideOpen ? (
        <div className="inv-drawer-overlay" onClick={() => setIsGuideOpen(false)}>
          <div className="inv-modal" onClick={(e) => e.stopPropagation()}>
            <header className="inv-drawer__header">
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 600 }}>Hướng dẫn nghiệp vụ kiểm kê kho</h3>
              <button type="button" className="inv-icon-btn" onClick={() => setIsGuideOpen(false)}>
                <X size={18} />
              </button>
            </header>
            <div className="inv-modal__body">
              <p><strong>1. Tồn hiện tại:</strong> Thời gian tính từ lần nhập kho gần nhất đến hiện tại.</p>
              <p><strong>2. Tồn lũy kế:</strong> Tổng thời gian thực tế kiện hàng nằm trong kho qua tất cả các đợt nhập – xuất (không tính thời gian bưu tá đang đi giao).</p>
              <p><strong>3. Phân loại tuổi tồn:</strong> Dưới 24h (Bình thường), 24–48h (Theo dõi), 48–72h (Cảnh báo), trên 72h (Quá hạn).</p>
              <p><strong>4. Đối soát chốt ca:</strong> Chỉ kết luận kiểm thiếu hoặc chênh lệch sau khi phiên kiểm kê đã chốt.</p>
            </div>
          </div>
        </div>
      ) : null}

      {/* SHIPMENT DETAIL DRAWER */}
      {inspectedRow ? (
        <InventoryDetailDrawer
          row={inspectedRow}
          accessToken={accessToken}
          onClose={() => setInspectedRow(null)}
        />
      ) : null}
    </section>
  );
}
export default OpsMetricsInventoryMonitorPage;
