import React, { useMemo, useState } from 'react';
import { Button, Card, Descriptions, Drawer, Input, Select, Space, Table, Tag, Typography } from 'antd';
import { DownloadOutlined, SearchOutlined } from '@ant-design/icons';
import { VANMINH_COLORS, VmPageHeader, vmToast } from '@vm/ui';

import { useAdminAuditLogsQuery } from '../../features/audit/audit.api';
import type { AdminAuditLogDto, AdminAuditSourceFilter } from '../../features/audit/audit.types';
import { useAuthStore } from '../../store/authStore';

const { Text } = Typography;

type DateRangePreset = 'today' | '7d' | '30d' | 'all';

function formatShortTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const mo = String(d.getMonth() + 1).padStart(2, '0');
  return `${hh}:${mm}, ${dd}/${mo}`;
}

function getActorLabel(log: AdminAuditLogDto): string {
  return log.actorUsername || log.actorId || 'Hệ thống';
}

function getSourceLabel(source: string): string {
  return source === 'auth-service' ? 'Tài khoản & Phân quyền' : 'Danh mục & Bưu cục';
}

function summarizeAction(log: AdminAuditLogDto): string {
  const target = [log.entityType, log.entityId].filter(Boolean).join(' #');
  return target ? `${log.action} — ${target}` : log.action;
}

export function AdminAuditLogPage(): React.JSX.Element {
  const accessToken = useAuthStore((state) => state.session?.tokens.accessToken ?? null);
  const [datePreset, setDatePreset] = useState<DateRangePreset>('30d');
  const [sourceFilter, setSourceFilter] = useState<AdminAuditSourceFilter>('all');
  const [actorFilter, setActorFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [selectedLog, setSelectedLog] = useState<AdminAuditLogDto | null>(null);

  const logsQuery = useAdminAuditLogsQuery(accessToken, { source: sourceFilter, limit: '200' });
  const allLogs: AdminAuditLogDto[] = useMemo(() => {
    const raw = logsQuery.data;
    return Array.isArray(raw) ? raw : ((raw as { items?: AdminAuditLogDto[] } | undefined)?.items ?? []);
  }, [logsQuery.data]);

  const distinctActors = useMemo(() => {
    return Array.from(new Set(allLogs.map(getActorLabel))).sort();
  }, [allLogs]);

  const filteredLogs = useMemo(() => {
    const now = Date.now();
    const cutoff =
      datePreset === 'today'
        ? new Date().setHours(0, 0, 0, 0)
        : datePreset === '7d'
          ? now - 7 * 86400000
          : datePreset === '30d'
            ? now - 30 * 86400000
            : 0;
    const kw = search.trim().toLowerCase();

    return allLogs.filter((log) => {
      if (cutoff > 0) {
        const ts = new Date(log.createdAt).getTime();
        if (!Number.isNaN(ts) && ts < cutoff) return false;
      }
      if (actorFilter !== 'ALL' && getActorLabel(log) !== actorFilter) return false;
      if (kw) {
        const hay = `${getActorLabel(log)} ${log.action} ${log.entityType || ''} ${log.entityId || ''} ${JSON.stringify(log.afterData || '')}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
  }, [allLogs, datePreset, actorFilter, search]);

  const handleExportCsv = () => {
    const headers = ['Lúc', 'Người thực hiện', 'Phân hệ', 'Việc đã làm'];
    const escape = (v: string) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv =
      '\uFEFF' +
      [
        headers.map(escape).join(','),
        ...filteredLogs.map((l) =>
          [formatShortTime(l.createdAt), getActorLabel(l), getSourceLabel(l.source), summarizeAction(l)].map(escape).join(','),
        ),
      ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nhat-ky-he-thong-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    vmToast.success(`Đã xuất ${filteredLogs.length} dòng nhật ký hệ thống.`);
  };

  return (
    <Space orientation="vertical" size={20} style={{ width: '100%' }}>
      {/* 100% Smartpost Văn Minh Airy Header (/cai-dat/nhat-ky) */}
      <VmPageHeader
        breadcrumb="Cài đặt hệ thống • Nhân sự"
        title="Nhật ký hệ thống"
        subtitle="Ghi tự động mọi thao tác, giữ 2.000 dòng gần nhất."
        extra={
          <>
            <Select
              value={datePreset}
              onChange={(v) => setDatePreset(v as DateRangePreset)}
              style={{ width: 155 }}
              options={[
                { label: 'Hôm nay', value: 'today' },
                { label: '7 ngày gần nhất', value: '7d' },
                { label: '30 ngày gần nhất', value: '30d' },
                { label: 'Tất cả', value: 'all' },
              ]}
            />
            <Input
              allowClear
              prefix={<SearchOutlined style={{ color: VANMINH_COLORS.textMuted }} />}
              placeholder="Mã đơn, việc đã làm"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              style={{ width: 240 }}
            />
            <Button icon={<DownloadOutlined />} onClick={handleExportCsv}>
              Xuất CSV
            </Button>
          </>
        }
      />

      {/* 14px White Sheet matching cpn-overview.vercel.app/cai-dat/nhat-ky */}
      <Card
        styles={{ body: { padding: 0 } }}
        style={{ borderRadius: 14, borderColor: VANMINH_COLORS.border, overflow: 'hidden' }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12,
            flexWrap: 'wrap',
            padding: '14px 20px',
            borderBottom: `1px solid ${VANMINH_COLORS.border}`,
          }}
        >
          <Text style={{ fontSize: 14, color: VANMINH_COLORS.textSecondary, fontWeight: 500 }}>
            {filteredLogs.length.toLocaleString('vi-VN')} thao tác
          </Text>
          <Space size={10} wrap>
            <Select
              value={sourceFilter}
              onChange={(v) => setSourceFilter(v as AdminAuditSourceFilter)}
              style={{ width: 190 }}
              options={[
                { label: 'Mọi phân hệ', value: 'all' },
                { label: 'Tài khoản & Phân quyền', value: 'auth-service' },
                { label: 'Danh mục & Bưu cục', value: 'masterdata-service' },
              ]}
            />
            <Select
              showSearch
              value={actorFilter}
              onChange={setActorFilter}
              style={{ width: 185 }}
              options={[
                { label: 'Mọi nhân viên', value: 'ALL' },
                ...distinctActors.map((a) => ({ label: a, value: a })),
              ]}
            />
          </Space>
        </div>

        <Table<AdminAuditLogDto>
          rowKey="id"
          loading={logsQuery.isLoading}
          dataSource={filteredLogs}
          pagination={{
            defaultPageSize: 15,
            showSizeChanger: true,
            pageSizeOptions: ['15', '30', '50', '100'],
            style: { padding: '0 16px' },
          }}
          onRow={(record) => ({
            onClick: () => setSelectedLog(record),
            style: { cursor: 'pointer' },
          })}
          columns={[
            {
              title: 'Lúc',
              dataIndex: 'createdAt',
              width: 140,
              render: (v: string) => (
                <span style={{ color: VANMINH_COLORS.textSecondary, fontVariantNumeric: 'tabular-nums' }}>
                  {formatShortTime(v)}
                </span>
              ),
            },
            {
              title: 'Người thực hiện',
              width: 200,
              render: (_, log) => (
                <strong style={{ color: VANMINH_COLORS.textPrimary }}>{getActorLabel(log)}</strong>
              ),
            },
            {
              title: 'Phân hệ',
              dataIndex: 'source',
              width: 190,
              render: (src: string) => (
                <Tag
                  style={{
                    margin: 0,
                    background: VANMINH_COLORS.primarySoft,
                    color: VANMINH_COLORS.primary,
                    border: 'none',
                    fontWeight: 500,
                  }}
                >
                  {getSourceLabel(src)}
                </Tag>
              ),
            },
            {
              title: 'Việc đã làm',
              render: (_, log) => (
                <span style={{ color: VANMINH_COLORS.textPrimary }}>{summarizeAction(log)}</span>
              ),
            },
          ]}
        />
      </Card>

      <Drawer
        title="Chi tiết Nhật ký thao tác"
        placement="right"
        size="default"
        open={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
      >
        {selectedLog && (
          <Descriptions bordered size="small" column={1}>
            <Descriptions.Item label="Thời gian">{formatShortTime(selectedLog.createdAt)}</Descriptions.Item>
            <Descriptions.Item label="Người thực hiện">{getActorLabel(selectedLog)}</Descriptions.Item>
            <Descriptions.Item label="Phân hệ">{getSourceLabel(selectedLog.source)}</Descriptions.Item>
            <Descriptions.Item label="Hành động">{selectedLog.action}</Descriptions.Item>
            <Descriptions.Item label="Đối tượng">{selectedLog.entityType || '—'} {selectedLog.entityId || ''}</Descriptions.Item>
            <Descriptions.Item label="Dữ liệu thay đổi">
              <pre style={{ margin: 0, fontSize: 12, maxHeight: 280, overflow: 'auto' }}>
                {JSON.stringify(selectedLog.afterData ?? selectedLog.beforeData ?? {}, null, 2)}
              </pre>
            </Descriptions.Item>
          </Descriptions>
        )}
      </Drawer>
    </Space>
  );
}
