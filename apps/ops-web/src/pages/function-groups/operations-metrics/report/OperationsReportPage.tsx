import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, Col, Input, Row, Select, Space, Tabs, Tag, Typography } from 'antd';
import {
  AlertOutlined,
  BarChartOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  DownloadOutlined,
  InboxOutlined,
  ReloadOutlined,
  SearchOutlined,
  ShopOutlined,
} from '@ant-design/icons';
import { VANMINH_COLORS, VmDataTable, VmPageHeader, VmStatCard } from '@vm/ui';

import { useHubsQuery } from '../../../../features/masterdata/masterdata.api';
import { useManifestsQuery } from '../../../../features/manifests/manifests.api';
import { useNdrCasesQuery } from '../../../../features/ndr/ndr.api';
import { useShipmentsQuery } from '../../../../features/shipments/shipments.api';
import type { ShipmentListItemDto } from '../../../../features/shipments/shipments.types';
import { useTasksQuery } from '../../../../features/tasks/tasks.api';
import { routePaths } from '../../../../navigation/routes';
import { useAuthStore } from '../../../../store/authStore';
import { formatShipmentStatusLabel } from '../../../../utils/logisticsLabels';
import { CopyableShipmentCode } from '../../../shared/CopyableShipmentCode';

const { Text } = Typography;

type ReportStatusFilter = 'all' | 'open' | 'delivered' | 'exception' | 'overdue';

const FINAL_STATUSES = new Set(['DELIVERED', 'RETURN_COMPLETED', 'CANCELLED']);
const EXCEPTION_STATUSES = new Set(['DELIVERY_FAILED', 'NDR_CREATED', 'RETURN_STARTED', 'RETURN_COMPLETED']);

function normalizeCode(v: string | null | undefined): string {
  return (v ?? '').trim().toUpperCase();
}

function ageHours(iso: string | null | undefined): number {
  if (!iso) return 0;
  const ts = new Date(iso).getTime();
  return Number.isNaN(ts) ? 0 : Math.max(0, Math.floor((Date.now() - ts) / 3600000));
}

function resolveHub(s: ShipmentListItemDto): string {
  return (
    normalizeCode(s.currentLocation) ||
    normalizeCode(s.receiverHubCode) ||
    normalizeCode(s.destinationHubCode) ||
    normalizeCode(s.originHubCode) ||
    'CHUA_XAC_DINH'
  );
}

export function OperationsReportPage(): React.JSX.Element {
  const accessToken = useAuthStore((s) => s.session?.tokens.accessToken ?? null);
  const [statusFilter, setStatusFilter] = useState<ReportStatusFilter>('all');
  const [hubFilter, setHubFilter] = useState<string>('ALL');
  const [keyword, setKeyword] = useState('');

  const shipmentsQuery = useShipmentsQuery(accessToken, {}, { refetchInterval: 60000 });
  const hubsQuery = useHubsQuery(accessToken, {});
  const tasksQuery = useTasksQuery(accessToken, {}, { refetchInterval: 60000 });
  const manifestsQuery = useManifestsQuery(accessToken);
  const ndrQuery = useNdrCasesQuery(accessToken);

  const hubNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const h of hubsQuery.data ?? []) {
      map.set(normalizeCode(h.code), h.name);
    }
    return map;
  }, [hubsQuery.data]);

  const allShipments = shipmentsQuery.data ?? [];

  const filteredShipments = useMemo(() => {
    const kw = keyword.trim().toLowerCase();
    return allShipments.filter((s) => {
      const hub = resolveHub(s);
      if (hubFilter !== 'ALL' && hub !== hubFilter) return false;
      const isFinal = FINAL_STATUSES.has(s.currentStatus);
      const isDelivered = s.currentStatus === 'DELIVERED';
      const isException = EXCEPTION_STATUSES.has(s.currentStatus);
      const isOverdue = !isFinal && ageHours(s.createdAt) >= 48;
      if (statusFilter === 'open' && isFinal) return false;
      if (statusFilter === 'delivered' && !isDelivered) return false;
      if (statusFilter === 'exception' && !isException) return false;
      if (statusFilter === 'overdue' && !isOverdue) return false;
      if (kw) {
        const hay = `${s.shipmentCode} ${hub} ${hubNameMap.get(hub) || ''} ${s.senderName || ''} ${s.receiverName || ''}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [allShipments, hubFilter, statusFilter, keyword, hubNameMap]);

  const hubRows = useMemo(() => {
    const map = new Map<
      string,
      { key: string; hubCode: string; hubName: string; total: number; delivered: number; open: number; exception: number; overdue: number; slaRate: number }
    >();
    for (const s of filteredShipments) {
      const hubCode = resolveHub(s);
      const row = map.get(hubCode) || {
        key: hubCode,
        hubCode,
        hubName: hubNameMap.get(hubCode) || hubCode,
        total: 0,
        delivered: 0,
        open: 0,
        exception: 0,
        overdue: 0,
        slaRate: 0,
      };
      row.total += 1;
      if (s.currentStatus === 'DELIVERED') row.delivered += 1;
      if (!FINAL_STATUSES.has(s.currentStatus)) {
        row.open += 1;
        if (ageHours(s.createdAt) >= 48) row.overdue += 1;
      }
      if (EXCEPTION_STATUSES.has(s.currentStatus)) row.exception += 1;
      map.set(hubCode, row);
    }
    return Array.from(map.values())
      .map((r) => ({ ...r, slaRate: r.total > 0 ? Math.round(((r.total - r.overdue) / r.total) * 100) : 100 }))
      .sort((a, b) => b.total - a.total);
  }, [filteredShipments, hubNameMap]);

  const kpis = useMemo(() => {
    const total = filteredShipments.length;
    const delivered = filteredShipments.filter((s) => s.currentStatus === 'DELIVERED').length;
    const overdue = filteredShipments.filter((s) => !FINAL_STATUSES.has(s.currentStatus) && ageHours(s.createdAt) >= 48).length;
    const exceptions = filteredShipments.filter((s) => EXCEPTION_STATUSES.has(s.currentStatus)).length;
    return {
      total,
      delivered,
      overdue,
      exceptions,
      deliveryRate: total > 0 ? ((delivered / total) * 100).toFixed(1) : '0.0',
    };
  }, [filteredShipments]);

  const handleExport = () => {
    const headers = ['Mã Hub', 'Tên Bưu cục', 'Tổng đơn', 'Đã giao', 'Đang xử lý', 'Quá hạn >48h', 'Sự cố/NDR', 'SLA Đạt %'];
    const escape = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv =
      '\uFEFF' +
      [
        headers.map(escape).join(','),
        ...hubRows.map((r) => [r.hubCode, r.hubName, r.total, r.delivered, r.open, r.overdue, r.exception, r.slaRate].map(escape).join(',')),
      ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bao-cao-van-hanh-kpi-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div style={{ padding: '24px 24px 36px', background: VANMINH_COLORS.bgLayout, minHeight: '100%' }}>
      <Space orientation="vertical" size={24} style={{ width: '100%' }}>
        <VmPageHeader
          breadcrumb="Báo cáo & Chỉ số Vận hành • Bưu Chính Văn Minh"
          title="Báo cáo Vận hành & KPI Toàn mạng lưới"
          subtitle="Giám sát sản lượng khai thác, tỷ lệ phát thành công, tuân thủ SLA 48h và đơn ngoại lệ theo từng bưu cục."
          extra={
            <>
              <Link to={routePaths.analyticsDashboard}>
                <Button icon={<BarChartOutlined />}>Báo cáo Ban Giám đốc</Button>
              </Link>
              <Button
                icon={<ReloadOutlined />}
                onClick={() => {
                  shipmentsQuery.refetch();
                  tasksQuery.refetch();
                  manifestsQuery.refetch();
                  ndrQuery.refetch();
                }}
              >
                Làm mới
              </Button>
              <Button type="primary" icon={<DownloadOutlined />} onClick={handleExport}>
                Xuất Excel KPI
              </Button>
            </>
          }
        />

        <Row gutter={[16, 16]}>
          <Col xs={24} sm={12} lg={6}>
            <VmStatCard label="Tổng vận đơn trong kỳ" value={kpis.total} subtitle="Theo bộ lọc hiện tại" icon={<InboxOutlined />} tone="green" />
          </Col>
          <Col xs={24} sm={12} lg={6}>
            <VmStatCard label="Giao thành công" value={kpis.delivered} subtitle={`Tỷ lệ thành công: ${kpis.deliveryRate}%`} icon={<CheckCircleOutlined />} tone="green" />
          </Col>
          <Col xs={24} sm={12} lg={6}>
            <VmStatCard label="Đơn quá hạn SLA (>48h)" value={kpis.overdue} subtitle="Cần thúc đẩy giải phóng kho" icon={<ClockCircleOutlined />} tone="amber" />
          </Col>
          <Col xs={24} sm={12} lg={6}>
            <VmStatCard label="Đơn Sự cố / NDR" value={kpis.exceptions} subtitle={`Tổng case NDR hệ thống: ${(ndrQuery.data ?? []).length}`} icon={<AlertOutlined />} tone="red" />
          </Col>
        </Row>

        <Card size="small" style={{ borderRadius: 10, borderColor: VANMINH_COLORS.border }}>
          <Row gutter={[12, 12]} align="middle">
            <Col xs={24} md={10}>
              <Input
                allowClear
                prefix={<SearchOutlined style={{ color: VANMINH_COLORS.textMuted }} />}
                placeholder="Tìm mã vận đơn, bưu cục, người gửi/nhận..."
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
              />
            </Col>
            <Col xs={12} md={7}>
              <Select
                showSearch
                optionFilterProp="label"
                style={{ width: '100%' }}
                value={hubFilter}
                onChange={setHubFilter}
                options={[
                  { label: 'Tất cả Bưu cục / Hub', value: 'ALL' },
                  ...hubRows.map((h) => ({ label: `${h.hubCode} — ${h.hubName}`, value: h.hubCode })),
                ]}
              />
            </Col>
            <Col xs={12} md={7}>
              <Select
                style={{ width: '100%' }}
                value={statusFilter}
                onChange={(v) => setStatusFilter(v as ReportStatusFilter)}
                options={[
                  { label: 'Tất cả trạng thái', value: 'all' },
                  { label: 'Đang mở / Chưa kết thúc', value: 'open' },
                  { label: 'Giao thành công', value: 'delivered' },
                  { label: 'Quá hạn SLA >48h', value: 'overdue' },
                  { label: 'Sự cố / NDR / Hoàn', value: 'exception' },
                ]}
              />
            </Col>
          </Row>
        </Card>

        <Tabs
          defaultActiveKey="hubs"
          items={[
            {
              key: 'hubs',
              label: (
                <span>
                  <ShopOutlined /> Hiệu suất theo Bưu cục ({hubRows.length})
                </span>
              ),
              children: (
                <VmDataTable
                  title="Bảng tổng hợp KPI Vận hành theo Bưu cục"
                  totalBadge={hubRows.length}
                  dataSource={hubRows}
                  onExportCsv={handleExport}
                  columns={[
                    {
                      title: 'Bưu cục',
                      render: (_, r) => (
                        <div>
                          <strong>{r.hubName}</strong>
                          <div><Text type="secondary" style={{ fontSize: 12 }}>{r.hubCode}</Text></div>
                        </div>
                      ),
                    },
                    { title: 'Tổng đơn', dataIndex: 'total', align: 'right', sorter: (a, b) => a.total - b.total },
                    { title: 'Đã giao', dataIndex: 'delivered', align: 'right', render: (v: number) => <Tag color="green">{v}</Tag> },
                    { title: 'Đang xử lý', dataIndex: 'open', align: 'right' },
                    { title: 'Quá hạn >48h', dataIndex: 'overdue', align: 'right', render: (v: number) => (v > 0 ? <Tag color="red">{v}</Tag> : 0) },
                    { title: 'Sự cố NDR', dataIndex: 'exception', align: 'right', render: (v: number) => (v > 0 ? <Tag color="orange">{v}</Tag> : 0) },
                    { title: 'Tỷ lệ SLA', dataIndex: 'slaRate', align: 'right', render: (v: number) => <strong>{v}%</strong> },
                  ]}
                />
              ),
            },
            {
              key: 'shipments',
              label: (
                <span>
                  <InboxOutlined /> Danh sách Vận đơn chi tiết ({filteredShipments.length})
                </span>
              ),
              children: (
                <VmDataTable
                  title="Danh sách Vận đơn trong báo cáo"
                  totalBadge={filteredShipments.length}
                  rowKey="id"
                  dataSource={filteredShipments}
                  columns={[
                    { title: 'Mã vận đơn', dataIndex: 'shipmentCode', render: (c: string) => <CopyableShipmentCode code={c} /> },
                    { title: 'Trạng thái', dataIndex: 'currentStatus', render: (st: string) => <Tag>{formatShipmentStatusLabel(st)}</Tag> },
                    { title: 'Bưu cục hiện tại', render: (_, s) => hubNameMap.get(resolveHub(s)) || resolveHub(s) },
                    { title: 'Người gửi', dataIndex: 'senderName', render: (v: string | null) => v || '—' },
                    { title: 'Người nhận', dataIndex: 'receiverName', render: (v: string | null) => v || '—' },
                    { title: 'Tuổi đơn', align: 'right', render: (_, s) => <Tag color={ageHours(s.createdAt) >= 48 ? 'red' : 'green'}>{ageHours(s.createdAt)}h</Tag> },
                  ]}
                />
              ),
            },
          ]}
        />
      </Space>
    </div>
  );
}
