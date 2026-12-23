import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Col,
  Drawer,
  Input,
  Modal,
  Popover,
  Progress,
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
  AuditOutlined,
  BarcodeOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  DownloadOutlined,
  EyeOutlined,
  FilterOutlined,
  HistoryOutlined,
  InboxOutlined,
  QuestionCircleOutlined,
  ReloadOutlined,
  RollbackOutlined,
  SearchOutlined,
  SettingOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import { VANMINH_COLORS, VmDataTable, VmPageHeader, VmStatCard, vmToast } from '@vm/ui';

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

const { Text } = Typography;

type InventoryTab = 'inventory' | 'physical_audit' | 'movements' | 'anomalies' | 'audit_logs';

interface ScannedAuditEntry {
  key: string;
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
  status: true,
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
  status: 'Trạng thái',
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
    responsibleRows,
    courierHubGroups,
    hubOptions,
    distinctActors,
    isLoading,
    loadError,
    refetchAll,
    stats: { totalInventoryCount, scannedTodayCount, missingScanCount, over72hCount, auditCompliancePercent },
  } = useInventoryMonitorData({ session });

  const inboundMutation = useInboundScanMutation(accessToken);

  const [activeTab, setActiveTab] = useState<InventoryTab>('inventory');
  const [selectedRowKeys, setSelectedRowKeys] = useState<React.Key[]>([]);
  const [inspectedRow, setInspectedRow] = useState<InventoryAuditRow | null>(null);
  const [isAdvancedFilterOpen, setIsAdvancedFilterOpen] = useState(false);
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState<Date>(() => new Date());

  // Advanced filter states
  const [codFilter, setCodFilter] = useState<'ALL' | 'COD' | 'NO_COD'>('ALL');
  const [reentryOnly, setReentryOnly] = useState(false);
  const [multiCodesRaw, setMultiCodesRaw] = useState('');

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
  const [scannedEntries, setScannedEntries] = useState<ScannedAuditEntry[]>([]);
  const [scanFeedback, setScanFeedback] = useState<{ type: 'success' | 'warning' | 'error'; text: string } | null>(null);
  const scanInputRef = useRef<any>(null);

  const multiCodesSet = useMemo(() => {
    const parsed = parseMultipleShipmentCodes(multiCodesRaw);
    return parsed.length > 0 ? new Set(parsed) : null;
  }, [multiCodesRaw]);

  const displayedRows = useMemo(() => {
    return responsibleRows
      .filter((row) => {
        if (codFilter === 'COD' && !(row.shipment.codAmount && row.shipment.codAmount > 0)) return false;
        if (codFilter === 'NO_COD' && row.shipment.codAmount && row.shipment.codAmount > 0) return false;
        if (reentryOnly && !row.hasNdr && row.shipment.currentStatus !== 'DELIVERY_FAILED') return false;
        if (multiCodesSet && !multiCodesSet.has(normalizeCode(row.shipment.shipmentCode))) return false;
        return true;
      })
      .sort((a, b) => b.ageHours - a.ageHours);
  }, [responsibleRows, codFilter, reentryOnly, multiCodesSet]);

  const reentryCount = useMemo(
    () => responsibleRows.filter((r) => r.hasNdr || r.shipment.currentStatus === 'DELIVERY_FAILED').length,
    [responsibleRows],
  );

  const totalWeightKg = useMemo(
    () =>
      responsibleRows.reduce((sum, r) => {
        const meta = (r.shipment.metadata as Record<string, unknown> | null) || {};
        const w = Number(meta.weightKg ?? meta.weight ?? 0.5);
        return sum + (Number.isFinite(w) ? w : 0.5);
      }, 0),
    [responsibleRows],
  );

  const longestAgeHours = useMemo(
    () => responsibleRows.reduce((max, r) => Math.max(max, r.ageHours), 0),
    [responsibleRows],
  );

  const anomalyRows = useMemo(
    () =>
      responsibleRows.filter(
        (r) => r.agingTier === 'OVER_72H' || r.hasNdr || r.shipment.currentStatus === 'DELIVERY_FAILED',
      ),
    [responsibleRows],
  );

  const handleRefresh = () => {
    void refetchAll();
    setLastUpdatedAt(new Date());
    vmToast.success('Đã làm mới dữ liệu kiểm kê kho bưu cục.');
  };

  const handleResetFilters = () => {
    setHubFilter('ALL');
    setAuditStatusFilter('ALL');
    setAgingTierFilter('ALL');
    setCourierFilter('ALL');
    setActorFilter('ALL');
    setKeyword('');
    setCodFilter('ALL');
    setReentryOnly(false);
    setMultiCodesRaw('');
  };

  const handleScanBarcode = async () => {
    const code = normalizeCode(barcodeInput);
    if (!code) return;
    setBarcodeInput('');
    if (sessionStatus !== 'IN_PROGRESS') setSessionStatus('IN_PROGRESS');

    const already = scannedEntries.some((e) => e.code === code);
    const matched = responsibleRows.find((r) => normalizeCode(r.shipment.shipmentCode) === code);

    let result: ScannedAuditEntry['result'] = 'MATCHED';
    let note = 'Khớp tồn kho hệ thống';
    let syncedToServer = false;

    if (already) {
      result = 'DUPLICATE';
      note = 'Mã vận đơn đã được quét trong phiên này';
      setScanFeedback({ type: 'warning', text: `Mã ${code} bị quét trùng trong phiên.` });
    } else if (!matched) {
      result = 'SURPLUS';
      note = 'Không nằm trong danh sách tồn kho hiện tại (hàng thừa / sai trạng thái)';
      setScanFeedback({ type: 'warning', text: `Mã ${code} không khớp danh sách tồn kho (ghi nhận thừa).` });
    } else if (hubFilter !== 'ALL' && matched.hubCode !== hubFilter) {
      result = 'WRONG_HUB';
      note = `Đơn thuộc bưu cục ${matched.hubCode}, khác bưu cục đang kiểm ${hubFilter}`;
      setScanFeedback({ type: 'error', text: `Mã ${code} lệch bưu cục (${matched.hubCode}).` });
    } else {
      try {
        await inboundMutation.mutateAsync({
          shipmentCode: code,
          locationCode: matched.hubCode,
          note: `Kiểm kê kho ngày ${inventoryDate}`,
          idempotencyKey: createIdempotencyKey('inv-audit'),
        });
        syncedToServer = true;
        note = 'Khớp hệ thống & đã đồng bộ quét kiểm kê lên server';
      } catch (err) {
        note = `Khớp hệ thống (ghi nhận cục bộ: ${getErrorMessage(err)})`;
      }
      setScanFeedback({ type: 'success', text: `Đã quét khớp đơn ${code} tại ${matched.hubCode}.` });
    }

    setScannedEntries((prev) => [
      { key: `${code}_${Date.now()}`, code, scannedAt: new Date().toISOString(), result, note, syncedToServer },
      ...prev,
    ]);
    scanInputRef.current?.focus?.();
  };

  const activeFilterChips: { key: string; label: string; onClear: () => void }[] = [];
  if (hubFilter !== 'ALL') activeFilterChips.push({ key: 'hub', label: `Bưu cục: ${hubFilter}`, onClear: () => setHubFilter('ALL') });
  if (agingTierFilter !== 'ALL') activeFilterChips.push({ key: 'age', label: `Tuổi tồn: ${formatAgingTierLabel(agingTierFilter)}`, onClear: () => setAgingTierFilter('ALL') });
  if (auditStatusFilter !== 'ALL') activeFilterChips.push({ key: 'audit', label: `Kiểm kê: ${auditStatusFilter === 'SCANNED' ? 'Đã kiểm' : 'Chưa kiểm'}`, onClear: () => setAuditStatusFilter('ALL') });
  if (codFilter !== 'ALL') activeFilterChips.push({ key: 'cod', label: codFilter === 'COD' ? 'Có COD' : 'Không COD', onClear: () => setCodFilter('ALL') });
  if (reentryOnly) activeFilterChips.push({ key: 'reentry', label: 'Chỉ đơn quay kho / NDR', onClear: () => setReentryOnly(false) });
  if (multiCodesSet) activeFilterChips.push({ key: 'multi', label: `${multiCodesSet.size} mã dán hàng loạt`, onClear: () => setMultiCodesRaw('') });

  const inventoryColumns: ColumnsType<InventoryAuditRow> = useMemo(() => {
    const cols: ColumnsType<InventoryAuditRow> = [];
    if (visibleCols.code) {
      cols.push({
        title: 'Mã vận đơn',
        key: 'code',
        fixed: 'left',
        width: 175,
        render: (_, r) => <CopyableShipmentCode code={r.shipment.shipmentCode} />,
      });
    }
    if (visibleCols.parcelInfo) {
      cols.push({
        title: 'Thông tin hàng',
        key: 'parcelInfo',
        width: 140,
        render: (_, r) => {
          const meta = (r.shipment.metadata as Record<string, unknown> | null) || {};
          const weight = Number(meta.weightKg ?? meta.weight ?? 0.5);
          return (
            <div>
              <Tag style={{ marginBottom: 2 }}>{r.shipment.serviceType || 'STANDARD'}</Tag>
              <div><Text type="secondary" style={{ fontSize: 12 }}>{weight} kg</Text></div>
            </div>
          );
        },
      });
    }
    if (visibleCols.location) {
      cols.push({
        title: 'Vị trí hiện tại',
        key: 'location',
        width: 130,
        render: (_, r) => (
          <div>
            <strong>{r.hubCode}</strong>
            <div><Text type="secondary" style={{ fontSize: 12 }}>{r.shipment.currentLocation || r.hubCode}</Text></div>
          </div>
        ),
      });
    }
    if (visibleCols.currentAge) {
      cols.push({
        title: 'Tồn hiện tại',
        key: 'currentAge',
        width: 155,
        sorter: (a, b) => a.ageHours - b.ageHours,
        render: (_, r) => (
          <Tag color={r.agingTier === 'OVER_72H' ? 'red' : r.agingTier === '48H_TO_72H' ? 'orange' : 'green'}>
            {formatDurationDetailedVi(Math.max(0, r.ageHours - 24))}
          </Tag>
        ),
      });
    }
    if (visibleCols.accumulatedAge) {
      cols.push({
        title: 'Tồn lũy kế',
        key: 'accumulatedAge',
        width: 155,
        sorter: (a, b) => a.ageHours - b.ageHours,
        render: (_, r) => <strong>{formatDurationDetailedVi(r.ageHours)}</strong>,
      });
    }
    if (visibleCols.status) {
      cols.push({
        title: 'Trạng thái',
        key: 'status',
        width: 150,
        render: (_, r) => <Tag color={r.hasNdr ? 'red' : 'blue'}>{r.statusLabel}</Tag>,
      });
    }
    if (visibleCols.reason) {
      cols.push({
        title: 'Lý do nhập gần nhất',
        key: 'reason',
        width: 210,
        render: (_, r) => (
          <span>{r.hasNdr ? 'Nhập kho lại do giao thất bại (NDR)' : 'Tiếp nhận hàng trạm (Inbound)'}</span>
        ),
      });
    }
    if (visibleCols.responsible) {
      cols.push({
        title: 'Người phụ trách',
        key: 'responsible',
        width: 200,
        render: (_, r) => (
          <div>
            <div style={{ fontWeight: 500 }}>{r.lastActor.actorName}</div>
            <Text type="secondary" style={{ fontSize: 12 }}>{r.lastActor.roleLabel}</Text>
          </div>
        ),
      });
    }
    if (visibleCols.auditStatus) {
      cols.push({
        title: 'Kiểm kê',
        key: 'auditStatus',
        width: 115,
        render: (_, r) =>
          r.auditStatus === 'SCANNED' ? (
            <Tag color="green">Đã kiểm</Tag>
          ) : (
            <Tag color="default">Chưa kiểm</Tag>
          ),
      });
    }
    if (visibleCols.cod) {
      cols.push({
        title: 'Thu hộ COD',
        key: 'cod',
        align: 'right',
        width: 130,
        render: (_, r) => formatVnd(r.shipment.codAmount || 0),
      });
    }
    if (visibleCols.createdAt) {
      cols.push({
        title: 'Ngày tạo đơn',
        key: 'createdAt',
        width: 150,
        render: (_, r) => formatDateTime(r.shipment.createdAt),
      });
    }
    if (visibleCols.receiver) {
      cols.push({
        title: 'Người nhận',
        key: 'receiver',
        width: 160,
        render: (_, r) => r.shipment.receiverName || '—',
      });
    }
    cols.push({
      title: 'Thao tác',
      key: 'action',
      fixed: 'right',
      width: 105,
      render: (_, r) => (
        <Button size="small" icon={<EyeOutlined />} onClick={() => setInspectedRow(r)}>
          Chi tiết
        </Button>
      ),
    });
    return cols;
  }, [visibleCols]);

  const columnPickerContent = (
    <div style={{ display: 'grid', gap: 6, minWidth: 180 }}>
      {(Object.keys(COLUMN_LABELS) as ColumnKey[]).map((key) => (
        <Checkbox
          key={key}
          checked={visibleCols[key]}
          disabled={key === 'code'}
          onChange={(e) => setVisibleCols((prev) => ({ ...prev, [key]: e.target.checked }))}
        >
          {COLUMN_LABELS[key]}
        </Checkbox>
      ))}
    </div>
  );

  return (
    <div style={{ padding: '24px 24px 36px', background: VANMINH_COLORS.bgLayout, minHeight: '100%' }}>
      <Space orientation="vertical" size={24} style={{ width: '100%' }}>
        <VmPageHeader
          breadcrumb="Bưu cục • Kiểm kê kho"
          title="Kiểm kê kho bưu cục"
          subtitle={`Cập nhật lúc ${lastUpdatedAt.toLocaleTimeString('vi-VN')} ${lastUpdatedAt.toLocaleDateString('vi-VN')} • Phạm vi: ${hubFilter === 'ALL' ? 'Toàn hệ thống được cấp quyền' : hubFilter}`}
          extra={
            <>
              <Select
                showSearch
                style={{ width: 200 }}
                value={hubFilter}
                onChange={setHubFilter}
                options={[
                  { label: 'Tất cả bưu cục', value: 'ALL' },
                  ...(Array.isArray(hubOptions)
                    ? hubOptions.map((h: any) =>
                        typeof h === 'string'
                          ? { label: h, value: h }
                          : { label: h.label || h.name || h.code || String(h), value: h.value || h.code || String(h) },
                      )
                    : []),
                ]}
              />
              <Input
                type="date"
                style={{ width: 155 }}
                value={inventoryDate}
                onChange={(e) => setInventoryDate(e.target.value)}
              />
              <Button icon={<ReloadOutlined />} onClick={handleRefresh}>
                Làm mới
              </Button>
              <Button
                icon={<DownloadOutlined />}
                onClick={() => exportInventoryRowsExcelCsv(displayedRows, inventoryDate)}
              >
                Xuất Excel
              </Button>
              <Button icon={<QuestionCircleOutlined />} onClick={() => setIsGuideOpen(true)} />
              <Button
                type="primary"
                icon={<BarcodeOutlined />}
                onClick={() => {
                  setActiveTab('physical_audit');
                  setSessionStatus('IN_PROGRESS');
                }}
              >
                Bắt đầu kiểm kê
              </Button>
            </>
          }
        />

        {loadError && <Alert type="error" showIcon message={loadError} />}

        {/* 4 Core KPI Cards */}
        <Row gutter={[16, 16]}>
          <Col xs={24} sm={12} lg={6}>
            <VmStatCard
              label="Tổng hàng tồn"
              value={totalInventoryCount}
              subtitle={`Tổng trọng lượng: ${totalWeightKg.toFixed(1)} kg`}
              icon={<InboxOutlined />}
              tone="green"
              onClick={() => {
                setAgingTierFilter('ALL');
                setReentryOnly(false);
                setAuditStatusFilter('ALL');
              }}
            />
          </Col>
          <Col xs={24} sm={12} lg={6}>
            <VmStatCard
              label="Tồn quá hạn (>72h)"
              value={over72hCount}
              subtitle={
                <span style={{ color: '#DC2626', fontWeight: 600 }}>
                  {totalInventoryCount > 0 ? Math.round((over72hCount / totalInventoryCount) * 100) : 0}% tổng tồn • Lâu nhất: {formatDurationDetailedVi(longestAgeHours)}
                </span>
              }
              icon={<WarningOutlined />}
              tone="red"
              active={agingTierFilter === 'OVER_72H'}
              onClick={() => setAgingTierFilter(agingTierFilter === 'OVER_72H' ? 'ALL' : 'OVER_72H')}
            />
          </Col>
          <Col xs={24} sm={12} lg={6}>
            <VmStatCard
              label="Nhập kho lại / Quay kho"
              value={reentryCount}
              subtitle="Đơn giao thất bại / nhập lại cần xử lý"
              icon={<RollbackOutlined />}
              tone="amber"
              active={reentryOnly}
              onClick={() => setReentryOnly((prev) => !prev)}
            />
          </Col>
          <Col xs={24} sm={12} lg={6}>
            <VmStatCard
              label="Chưa kiểm kê"
              value={missingScanCount}
              subtitle={
                <div>
                  <div>Đã kiểm: {scannedTodayCount}/{totalInventoryCount} ({auditCompliancePercent}%)</div>
                  <Progress percent={auditCompliancePercent} showInfo={false} size="small" strokeColor={VANMINH_COLORS.primary} />
                </div>
              }
              icon={<CheckCircleOutlined />}
              tone="blue"
              active={auditStatusFilter === 'MISSING'}
              onClick={() => setAuditStatusFilter(auditStatusFilter === 'MISSING' ? 'ALL' : 'MISSING')}
            />
          </Col>
        </Row>

        {/* 5 Tabs */}
        <Tabs
          activeKey={activeTab}
          onChange={(k) => setActiveTab(k as InventoryTab)}
          items={[
            {
              key: 'inventory',
              label: (
                <span>
                  <InboxOutlined /> Hàng tồn kho ({displayedRows.length})
                </span>
              ),
              children: (
                <Space orientation="vertical" size={12} style={{ width: '100%' }}>
                  <Card size="small" style={{ borderRadius: 10, borderColor: VANMINH_COLORS.border }}>
                    <Row gutter={[10, 10]} align="middle">
                      <Col xs={24} md={9}>
                        <Input
                          allowClear
                          prefix={<SearchOutlined style={{ color: VANMINH_COLORS.textMuted }} />}
                          placeholder="Tìm mã vận đơn, SĐT, người gửi/nhận, nhân viên..."
                          value={keyword}
                          onChange={(e) => setKeyword(e.target.value)}
                        />
                      </Col>
                      <Col xs={12} md={5}>
                        <Select
                          style={{ width: '100%' }}
                          value={agingTierFilter}
                          onChange={(v) => setAgingTierFilter(v as AgingTier)}
                          options={[
                            { label: 'Mọi thời gian tồn', value: 'ALL' },
                            { label: 'Bình thường (<24h)', value: 'UNDER_24H' },
                            { label: 'Theo dõi (24–48h)', value: '24H_TO_48H' },
                            { label: 'Cảnh báo (48–72h)', value: '48H_TO_72H' },
                            { label: 'Quá hạn (>72h)', value: 'OVER_72H' },
                          ]}
                        />
                      </Col>
                      <Col xs={12} md={4}>
                        <Select
                          style={{ width: '100%' }}
                          value={auditStatusFilter}
                          onChange={(v) => setAuditStatusFilter(v as InventoryFilter)}
                          options={[
                            { label: 'Tất cả kiểm kê', value: 'ALL' },
                            { label: 'Đã kiểm kê', value: 'SCANNED' },
                            { label: 'Chưa kiểm kê', value: 'MISSING' },
                          ]}
                        />
                      </Col>
                      <Col xs={24} md={6}>
                        <Space wrap>
                          <Button icon={<FilterOutlined />} onClick={() => setIsAdvancedFilterOpen(true)}>
                            Bộ lọc nâng cao
                          </Button>
                          {activeFilterChips.length > 0 && (
                            <Button type="link" onClick={handleResetFilters}>
                              Đặt lại
                            </Button>
                          )}
                        </Space>
                      </Col>
                    </Row>
                    {activeFilterChips.length > 0 && (
                      <div style={{ marginTop: 10, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {activeFilterChips.map((chip) => (
                          <Tag key={chip.key} closable color="green" onClose={chip.onClear}>
                            {chip.label}
                          </Tag>
                        ))}
                      </div>
                    )}
                  </Card>

                  <VmDataTable<InventoryAuditRow>
                    title="Danh sách Hàng tồn kho bưu cục"
                    totalBadge={displayedRows.length}
                    loading={isLoading}
                    rowKey={(r) => r.shipment.shipmentCode}
                    dataSource={displayedRows}
                    columns={inventoryColumns}
                    rowSelection={{
                      selectedRowKeys,
                      onChange: setSelectedRowKeys,
                    }}
                    onExportCsv={() => exportInventoryRowsExcelCsv(displayedRows, inventoryDate)}
                    toolbarExtra={
                      <Popover content={columnPickerContent} title="Tùy chỉnh cột hiển thị" trigger="click">
                        <Button icon={<SettingOutlined />}>Cột</Button>
                      </Popover>
                    }
                  />
                </Space>
              ),
            },
            {
              key: 'physical_audit',
              label: (
                <span>
                  <BarcodeOutlined /> Kiểm kê thực tế ({scannedEntries.length})
                </span>
              ),
              children: (
                <Space orientation="vertical" size={14} style={{ width: '100%' }}>
                  <Card style={{ borderRadius: 10, borderColor: VANMINH_COLORS.border }}>
                    <Row gutter={[16, 16]} align="middle">
                      <Col xs={24} md={14}>
                        <Space.Compact style={{ width: '100%' }}>
                          <Input
                            ref={scanInputRef}
                            size="large"
                            prefix={<BarcodeOutlined />}
                            placeholder="Quét hoặc nhập mã vận đơn tại kho rồi bấm Enter..."
                            value={barcodeInput}
                            onChange={(e) => setBarcodeInput(e.target.value)}
                            onPressEnter={() => void handleScanBarcode()}
                          />
                          <Button type="primary" size="large" onClick={() => void handleScanBarcode()}>
                            Quét mã
                          </Button>
                        </Space.Compact>
                      </Col>
                      <Col xs={24} md={10}>
                        <Space wrap>
                          <Tag color={sessionStatus === 'IN_PROGRESS' ? 'green' : 'default'}>
                            {sessionStatus === 'IN_PROGRESS' ? 'Đang kiểm kê' : sessionStatus === 'CLOSED' ? 'Đã chốt phiên' : 'Chưa bắt đầu'}
                          </Tag>
                          <Button
                            onClick={() => setSessionStatus(sessionStatus === 'IN_PROGRESS' ? 'CLOSED' : 'IN_PROGRESS')}
                          >
                            {sessionStatus === 'IN_PROGRESS' ? 'Chốt phiên kiểm kê' : 'Mở phiên mới'}
                          </Button>
                        </Space>
                      </Col>
                    </Row>
                    {scanFeedback && (
                      <Alert style={{ marginTop: 12 }} type={scanFeedback.type} showIcon message={scanFeedback.text} />
                    )}
                  </Card>

                  <VmDataTable<ScannedAuditEntry>
                    title="Kết quả đối chiếu quét thực tế trong phiên"
                    totalBadge={scannedEntries.length}
                    dataSource={scannedEntries}
                    columns={[
                      { title: 'Mã vận đơn', dataIndex: 'code', render: (c: string) => <CopyableShipmentCode code={c} /> },
                      { title: 'Thời điểm quét', dataIndex: 'scannedAt', render: (v: string) => formatDateTime(v) },
                      {
                        title: 'Kết quả đối chiếu',
                        dataIndex: 'result',
                        render: (res: ScannedAuditEntry['result']) =>
                          res === 'MATCHED' ? (
                            <Tag color="green">Khớp tồn kho</Tag>
                          ) : res === 'DUPLICATE' ? (
                            <Tag color="orange">Quét trùng</Tag>
                          ) : res === 'WRONG_HUB' ? (
                            <Tag color="red">Sai bưu cục</Tag>
                          ) : (
                            <Tag color="purple">Hàng thừa</Tag>
                          ),
                      },
                      { title: 'Ghi chú xử lý', dataIndex: 'note' },
                    ]}
                  />
                </Space>
              ),
            },
            {
              key: 'movements',
              label: (
                <span>
                  <HistoryOutlined /> Lịch sử xuất nhập
                </span>
              ),
              children: (
                <VmDataTable<InventoryAuditRow>
                  title="Lịch sử Xuất / Nhập kho gần nhất"
                  totalBadge={displayedRows.length}
                  rowKey={(r) => r.shipment.shipmentCode}
                  dataSource={displayedRows}
                  columns={[
                    { title: 'Mã vận đơn', render: (_, r) => <CopyableShipmentCode code={r.shipment.shipmentCode} /> },
                    { title: 'Bưu cục', dataIndex: 'hubCode' },
                    { title: 'Cập nhật gần nhất', render: (_, r) => formatDateTime(r.shipment.updatedAt) },
                    { title: 'Trạng thái', render: (_, r) => <Tag color="blue">{r.statusLabel}</Tag> },
                    { title: 'Người thao tác cuối', render: (_, r) => r.lastActor.actorName },
                    {
                      title: 'Hành trình',
                      render: (_, r) => (
                        <Button size="small" icon={<EyeOutlined />} onClick={() => setInspectedRow(r)}>
                          Xem chi tiết
                        </Button>
                      ),
                    },
                  ]}
                />
              ),
            },
            {
              key: 'anomalies',
              label: (
                <span>
                  <AlertOutlined /> Bất thường &amp; Chênh lệch ({anomalyRows.length})
                </span>
              ),
              children: (
                <Space orientation="vertical" size={14} style={{ width: '100%' }}>
                  <VmDataTable
                    title="Trách nhiệm giữ hàng theo Bưu tá / Nhóm Hub"
                    totalBadge={courierHubGroups.length}
                    rowKey={(g) => `${g.hubCode}_${g.courierId}`}
                    dataSource={courierHubGroups}
                    columns={[
                      { title: 'Bưu cục', dataIndex: 'hubCode' },
                      { title: 'Nhân viên / Bưu tá', dataIndex: 'courierName', render: (v: string) => <strong>{v}</strong> },
                      { title: 'Tổng kiện giữ', dataIndex: 'totalCount', align: 'right' },
                      {
                        title: 'Quá hạn >72h',
                        dataIndex: 'over72hCount',
                        align: 'right',
                        render: (v: number) => (v > 0 ? <Tag color="red">{v}</Tag> : 0),
                      },
                      {
                        title: 'Chưa kiểm kê',
                        dataIndex: 'missingScanCount',
                        align: 'right',
                        render: (v: number) => (v > 0 ? <Tag color="orange">{v}</Tag> : 0),
                      },
                    ]}
                  />

                  <VmDataTable<InventoryAuditRow>
                    title="Danh sách Kiện bất thường / Quá hạn SLA / Quay kho"
                    totalBadge={anomalyRows.length}
                    rowKey={(r) => r.shipment.shipmentCode}
                    dataSource={anomalyRows}
                    columns={[
                      { title: 'Mã vận đơn', render: (_, r) => <CopyableShipmentCode code={r.shipment.shipmentCode} /> },
                      { title: 'Bưu cục', dataIndex: 'hubCode' },
                      { title: 'Tuổi tồn', render: (_, r) => <Tag color="red">{formatDurationDetailedVi(r.ageHours)}</Tag> },
                      { title: 'Trạng thái', render: (_, r) => <Tag color="orange">{r.statusLabel}</Tag> },
                      { title: 'Phụ trách', render: (_, r) => r.lastActor.actorName },
                      {
                        title: 'Thao tác',
                        render: (_, r) => (
                          <Button size="small" icon={<EyeOutlined />} onClick={() => setInspectedRow(r)}>
                            Chi tiết
                          </Button>
                        ),
                      },
                    ]}
                  />
                </Space>
              ),
            },
            {
              key: 'audit_logs',
              label: (
                <span>
                  <AuditOutlined /> Nhật ký thao tác
                </span>
              ),
              children: (
                <VmDataTable<ScannedAuditEntry>
                  title="Nhật ký thao tác phiên kiểm kê"
                  totalBadge={scannedEntries.length}
                  dataSource={scannedEntries}
                  columns={[
                    { title: 'Thời gian', dataIndex: 'scannedAt', render: (v: string) => formatDateTime(v) },
                    { title: 'Người thực hiện', render: () => session?.user.username || 'ops' },
                    { title: 'Mã vận đơn', dataIndex: 'code' },
                    { title: 'Kết quả', dataIndex: 'result', render: (v: string) => <Tag>{v}</Tag> },
                    { title: 'Chi tiết', dataIndex: 'note' },
                  ]}
                />
              ),
            },
          ]}
        />
      </Space>

      {/* Advanced Filter Drawer */}
      <Drawer
        title="Bộ lọc nâng cao Kiểm kê kho"
        placement="right"
        size="default"
        open={isAdvancedFilterOpen}
        onClose={() => setIsAdvancedFilterOpen(false)}
        footer={
          <Space style={{ width: '100%', justifyContent: 'space-between' }}>
            <Button onClick={handleResetFilters}>Đặt lại tất cả</Button>
            <Button type="primary" onClick={() => setIsAdvancedFilterOpen(false)}>
              Áp dụng bộ lọc
            </Button>
          </Space>
        }
      >
        <Space orientation="vertical" size={14} style={{ width: '100%' }}>
          <div>
            <Text strong>Dán nhiều mã vận đơn (mỗi dòng 1 mã hoặc cách nhau dấu phẩy)</Text>
            <Input.TextArea
              rows={4}
              style={{ marginTop: 6 }}
              placeholder="VMCPN2026120001&#10;VMCPN2026120002"
              value={multiCodesRaw}
              onChange={(e) => setMultiCodesRaw(e.target.value)}
            />
          </div>
          <div>
            <Text strong>Lọc theo COD</Text>
            <Select
              style={{ width: '100%', marginTop: 6 }}
              value={codFilter}
              onChange={(v) => setCodFilter(v as 'ALL' | 'COD' | 'NO_COD')}
              options={[
                { label: 'Tất cả đơn', value: 'ALL' },
                { label: 'Chỉ đơn có thu hộ COD', value: 'COD' },
                { label: 'Chỉ đơn không COD', value: 'NO_COD' },
              ]}
            />
          </div>
          <div>
            <Text strong>Nhân viên thao tác cuối</Text>
            <Select
              showSearch
              style={{ width: '100%', marginTop: 6 }}
              value={actorFilter}
              onChange={setActorFilter}
              options={[
                { label: 'Tất cả nhân viên', value: 'ALL' },
                ...(Array.isArray(distinctActors)
                  ? distinctActors.map((a: any) =>
                      typeof a === 'string'
                        ? { label: a, value: a }
                        : { label: a.actorName || a.name || a.label || String(a), value: a.actorId || a.id || a.value || String(a) },
                    )
                  : []),
              ]}
            />
          </div>
          <Checkbox checked={reentryOnly} onChange={(e) => setReentryOnly(e.target.checked)}>
            Chỉ hiển thị đơn nhập kho lại / giao thất bại (NDR)
          </Checkbox>
        </Space>
      </Drawer>

      {/* SOP Guide Modal */}
      <Modal
        title="Quy chuẩn tính thời gian tồn kho & kiểm kê Bưu Chính Văn Minh"
        open={isGuideOpen}
        onCancel={() => setIsGuideOpen(false)}
        footer={<Button type="primary" onClick={() => setIsGuideOpen(false)}>Đã hiểu</Button>}
      >
        <Space orientation="vertical" size={8}>
          <Text><strong>• Tồn hiện tại:</strong> Tính từ lần nhập kho hợp lệ gần nhất đến hiện tại.</Text>
          <Text><strong>• Tồn lũy kế:</strong> Tổng thời gian kiện nằm trong kho qua tất cả các đợt nhập/xuất.</Text>
          <Text><strong>• Ngưỡng SLA:</strong> &lt;24h Bình thường • 24–48h Theo dõi • 48–72h Cảnh báo • &gt;72h Quá hạn.</Text>
        </Space>
      </Modal>

      {/* Detail Drawer */}
      {inspectedRow && (
        <InventoryDetailDrawer
          row={inspectedRow}
          accessToken={accessToken}
          onClose={() => setInspectedRow(null)}
        />
      )}
    </div>
  );
}
