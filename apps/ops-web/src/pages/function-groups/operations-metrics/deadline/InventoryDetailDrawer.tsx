import React, { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowDownUp,
  ChevronDown,
  Clock,
  Maximize2,
  Minimize2,
  Package,
  ShieldCheck,
  Warehouse,
  X,
} from 'lucide-react';

import { trackingClient } from '../../../../features/tracking/tracking.client';
import { formatDateTime } from '../../../../utils/format';
import { formatShipmentStatusLabel } from '../../../../utils/logisticsLabels';
import {
  computeStorageMetricsFromTimeline,
  formatAgingTierLabel,
  formatDurationDetailedVi,
  formatVnd,
  type InventoryAuditRow,
  type TimelineEventLike,
} from './inventoryMonitorHelpers';

interface InventoryDetailDrawerProps {
  row: InventoryAuditRow;
  accessToken: string | null;
  onClose: () => void;
}

type DrawerTab = 'overview' | 'timeline' | 'movements' | 'audit_history' | 'audit_logs';

export function InventoryDetailDrawer({
  row,
  accessToken,
  onClose,
}: InventoryDetailDrawerProps): React.JSX.Element {
  const [activeTab, setActiveTab] = useState<DrawerTab>('overview');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [sortOrder, setSortOrder] = useState<'desc' | 'asc'>('desc');
  const [expandedTechIds, setExpandedTechIds] = useState<Record<string, boolean>>({});

  const detailQuery = useQuery({
    queryKey: ['inventory-shipment-detail-timeline', row.shipment.shipmentCode],
    queryFn: () => trackingClient.detail(accessToken, row.shipment.shipmentCode),
    enabled: Boolean(row.shipment.shipmentCode),
    staleTime: 15000,
  });

  const timelineEvents: TimelineEventLike[] = useMemo(() => {
    const raw = detailQuery.data?.timeline ?? [];
    return [...raw].sort((a, b) => {
      const ta = new Date(a.occurredAt).getTime();
      const tb = new Date(b.occurredAt).getTime();
      return sortOrder === 'desc' ? tb - ta : ta - tb;
    });
  }, [detailQuery.data?.timeline, sortOrder]);

  const metrics = useMemo(
    () => computeStorageMetricsFromTimeline(row.shipment, detailQuery.data?.timeline ?? []),
    [detailQuery.data?.timeline, row.shipment],
  );

  const toggleTechDetails = (id: string) => {
    setExpandedTechIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div
      className="inv-drawer-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Chi tiết vận đơn ${row.shipment.shipmentCode}`}
    >
      <div
        className={`inv-drawer ${isFullscreen ? 'inv-drawer--fullscreen' : ''}`}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="inv-drawer__header">
          <div className="inv-drawer__title-group">
            <div className="inv-drawer__code-row">
              <strong className="inv-drawer__code">{row.shipment.shipmentCode}</strong>
              <span className="inv-badge inv-badge--info">{row.statusLabel}</span>
              <span
                className={`inv-badge ${
                  row.agingTier === 'OVER_72H'
                    ? 'inv-badge--error'
                    : row.agingTier === '48H_TO_72H'
                    ? 'inv-badge--warning'
                    : 'inv-badge--neutral'
                }`}
              >
                {formatAgingTierLabel(row.agingTier)}
              </span>
            </div>
            <span className="inv-drawer__subtitle">
              Bưu cục hiện tại: {row.hubCode} • Người phụ trách: {row.lastActor.actorName}
            </span>
          </div>

          <div className="inv-drawer__header-actions">
            <button
              type="button"
              className="inv-icon-btn"
              onClick={() => setIsFullscreen((prev) => !prev)}
              title={isFullscreen ? 'Thu nhỏ' : 'Mở rộng toàn màn hình'}
            >
              {isFullscreen ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
            </button>
            <button type="button" className="inv-icon-btn" onClick={onClose} title="Đóng">
              <X size={18} />
            </button>
          </div>
        </header>

        <nav className="inv-drawer__tabs" aria-label="Chi tiết vận đơn">
          {[
            { id: 'overview', label: 'Tổng quan' },
            { id: 'timeline', label: `Hành trình (${timelineEvents.length})` },
            { id: 'movements', label: `Xuất nhập kho (${metrics.storageSessions.length})` },
            { id: 'audit_history', label: 'Lịch sử kiểm kê' },
            { id: 'audit_logs', label: 'Nhật ký thao tác' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={`inv-drawer__tab ${activeTab === tab.id ? 'inv-drawer__tab--active' : ''}`}
              onClick={() => setActiveTab(tab.id as DrawerTab)}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        <div className="inv-drawer__body">
          {detailQuery.isLoading ? (
            <div className="inv-drawer__loading">Đang tải dữ liệu hành trình và lưu kho...</div>
          ) : null}

          {activeTab === 'overview' && (
            <div className="inv-drawer__section-stack">
              <div className="inv-drawer__metrics-grid">
                <div className="inv-drawer__metric-box">
                  <span>Tồn hiện tại</span>
                  <strong>
                    {metrics.currentStorageHours !== null
                      ? formatDurationDetailedVi(metrics.currentStorageHours)
                      : formatDurationDetailedVi(row.lastUpdateAgeHours)}
                  </strong>
                </div>
                <div className="inv-drawer__metric-box">
                  <span>Tồn lũy kế</span>
                  <strong>
                    {metrics.accumulatedStorageHours !== null
                      ? formatDurationDetailedVi(metrics.accumulatedStorageHours)
                      : formatDurationDetailedVi(row.cumulativeAgeHours)}
                  </strong>
                </div>
                <div className="inv-drawer__metric-box">
                  <span>Tuổi vận đơn</span>
                  <strong>{formatDurationDetailedVi(metrics.shipmentAgeHours ?? row.cumulativeAgeHours)}</strong>
                </div>
                <div className="inv-drawer__metric-box">
                  <span>Không thao tác</span>
                  <strong>{formatDurationDetailedVi(metrics.inactivityHours ?? row.lastUpdateAgeHours)}</strong>
                </div>
              </div>

              {metrics.hasIncompleteHistory ? (
                <div className="inv-drawer__notice">
                  Chưa có đầy đủ sự kiện nhập/xuất chi tiết trong lịch sử; đang hiển thị thời gian theo mốc tạo và cập nhật vận đơn.
                </div>
              ) : null}

              <div className="inv-drawer__info-card">
                <h4>
                  <Package size={15} /> Thông tin vận đơn &amp; Hàng hóa
                </h4>
                <div className="inv-drawer__kv-grid">
                  <div>
                    <span>Hàng hóa</span>
                    <strong>{row.shipment.serviceType || 'Tiêu chuẩn'}</strong>
                  </div>
                  <div>
                    <span>Khối lượng</span>
                    <strong>{row.shipment.weightKg ?? 0.5} kg</strong>
                  </div>
                  <div>
                    <span>Thu hộ COD</span>
                    <strong>{formatVnd(row.shipment.codAmount ?? 0)}</strong>
                  </div>
                  <div>
                    <span>Cước phí</span>
                    <strong>{formatVnd(row.shipment.shippingFee ?? 0)}</strong>
                  </div>
                  <div>
                    <span>Người gửi</span>
                    <strong>
                      {row.shipment.senderName || '---'} ({row.shipment.senderPhone || '---'})
                    </strong>
                  </div>
                  <div>
                    <span>Người nhận</span>
                    <strong>
                      {row.shipment.receiverName || row.customerName} ({row.shipment.receiverPhone || '---'})
                    </strong>
                  </div>
                  <div>
                    <span>Bưu cục gửi / nhận</span>
                    <strong>
                      {row.shipment.originHubCode || '---'} → {row.shipment.destinationHubCode || '---'}
                    </strong>
                  </div>
                  <div>
                    <span>Địa chỉ nhận</span>
                    <strong>{row.shipment.receiverAddress || '---'}</strong>
                  </div>
                </div>
              </div>

              <div className="inv-drawer__info-card">
                <h4>
                  <Warehouse size={15} /> Trạng thái lưu kho &amp; Trách nhiệm
                </h4>
                <div className="inv-drawer__kv-grid">
                  <div>
                    <span>Kho / Bưu cục hiện tại</span>
                    <strong>{row.hubCode}</strong>
                  </div>
                  <div>
                    <span>Người phụ trách xử lý</span>
                    <strong>
                      {row.lastActor.actorName} ({row.lastActor.actorId})
                    </strong>
                  </div>
                  <div>
                    <span>Số lần nhập / xuất / nhập lại</span>
                    <strong>
                      {metrics.inboundCount} nhập • {metrics.outboundCount} xuất • {metrics.reentryCount} nhập lại
                    </strong>
                  </div>
                  <div>
                    <span>Số lần giao thất bại</span>
                    <strong>{metrics.deliveryFailedCount} lần</strong>
                  </div>
                  <div>
                    <span>Ngày tạo vận đơn</span>
                    <strong>{row.shipment.createdAt ? formatDateTime(row.shipment.createdAt) : '---'}</strong>
                  </div>
                  <div>
                    <span>Nhập kho đầu tiên / gần nhất</span>
                    <strong>
                      {metrics.firstInboundAt ? formatDateTime(metrics.firstInboundAt) : '---'} /{' '}
                      {metrics.latestInboundAt ? formatDateTime(metrics.latestInboundAt) : '---'}
                    </strong>
                  </div>
                  <div>
                    <span>Nguyên nhân tồn kho</span>
                    <strong>{metrics.latestInboundReason}</strong>
                  </div>
                  <div>
                    <span>Kiểm kê ngày {row.inventoryScannedAt ? formatDateTime(row.inventoryScannedAt) : ''}</span>
                    <strong>{row.auditStatus === 'SCANNED_TODAY' ? 'Đã kiểm kê' : 'Chưa quét kiểm kê'}</strong>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'timeline' && (
            <div className="inv-drawer__section-stack">
              <div className="inv-drawer__toolbar-row">
                <span className="inv-drawer__count-label">
                  Hiển thị toàn bộ {timelineEvents.length} sự kiện từ lúc khởi tạo
                </span>
                <button
                  type="button"
                  className="inv-btn-secondary"
                  onClick={() => setSortOrder((prev) => (prev === 'desc' ? 'asc' : 'desc'))}
                >
                  <ArrowDownUp size={14} />
                  <span>{sortOrder === 'desc' ? 'Mới nhất trước' : 'Cũ nhất trước'}</span>
                </button>
              </div>

              {timelineEvents.length === 0 ? (
                <div className="inv-drawer__empty">Chưa ghi nhận sự kiện hành trình chi tiết cho vận đơn này.</div>
              ) : (
                <div className="inv-timeline">
                  {timelineEvents.map((ev, index) => {
                    const eventTitle = formatShipmentStatusLabel(
                      ev.statusAfterEventCode || ev.eventTypeCode || ev.eventType || 'UPDATED',
                    );
                    const isExpanded = Boolean(expandedTechIds[ev.id]);
                    return (
                      <div key={ev.id || index} className="inv-timeline__item">
                        <span className="inv-timeline__dot" />
                        <div className="inv-timeline__card">
                          <div className="inv-timeline__top">
                            <strong>{eventTitle}</strong>
                            <time>{formatDateTime(ev.occurredAt)}</time>
                          </div>
                          <div className="inv-timeline__meta">
                            <span>Bưu cục: {ev.locationCode || ev.locationText || row.hubCode}</span>
                            {ev.statusAfterEvent ? <span>Trạng thái: {ev.statusAfterEvent}</span> : null}
                          </div>
                          {ev.note ? <p className="inv-timeline__note">Ghi chú: {ev.note}</p> : null}
                          <button
                            type="button"
                            className="inv-timeline__tech-toggle"
                            onClick={() => toggleTechDetails(ev.id)}
                          >
                            <span>{isExpanded ? 'Ẩn chi tiết thao tác' : 'Xem chi tiết thao tác'}</span>
                            <ChevronDown
                              size={13}
                              style={{
                                transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)',
                                transition: 'transform 0.15s ease',
                              }}
                            />
                          </button>
                          {isExpanded ? (
                            <div className="inv-timeline__tech-box">
                              <div>Mã sự kiện: {ev.id}</div>
                              <div>Loại thao tác: {ev.eventTypeCode || ev.eventType || '---'}</div>
                              <div>Nguồn phát sinh: {ev.eventSource || 'SYSTEM'}</div>
                            </div>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === 'movements' && (
            <div className="inv-drawer__section-stack">
              {metrics.storageSessions.length === 0 ? (
                <div className="inv-drawer__empty">Chưa ghi nhận các đợt lưu kho xuất/nhập tách biệt.</div>
              ) : (
                <table className="inv-subtable">
                  <thead>
                    <tr>
                      <th>Đợt</th>
                      <th>Kho / Bưu cục</th>
                      <th>Thời gian nhập</th>
                      <th>Thời gian xuất</th>
                      <th>Thời lượng</th>
                      <th>Lý do</th>
                    </tr>
                  </thead>
                  <tbody>
                    {metrics.storageSessions.map((s) => (
                      <tr key={s.index}>
                        <td>Lần {s.index}</td>
                        <td>{s.warehouseCode}</td>
                        <td>{formatDateTime(s.inboundAt)}</td>
                        <td>{s.outboundAt ? formatDateTime(s.outboundAt) : 'Đang lưu kho'}</td>
                        <td>
                          <strong>{formatDurationDetailedVi(s.durationHours)}</strong>
                        </td>
                        <td>{s.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {activeTab === 'audit_history' && (
            <div className="inv-drawer__info-card">
              <h4>
                <ShieldCheck size={15} /> Trạng thái đối soát kiểm kê
              </h4>
              <div className="inv-drawer__kv-grid">
                <div>
                  <span>Trạng thái</span>
                  <strong>{row.auditStatus === 'SCANNED_TODAY' ? 'Đã quét kiểm kê' : 'Chưa quét trong phiên'}</strong>
                </div>
                <div>
                  <span>Thời gian quét</span>
                  <strong>{row.inventoryScannedAt ? formatDateTime(row.inventoryScannedAt) : 'Chưa có'}</strong>
                </div>
                <div>
                  <span>Lý do đối chiếu</span>
                  <strong>{row.missingReason}</strong>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'audit_logs' && (
            <div className="inv-drawer__section-stack">
              {timelineEvents.length === 0 ? (
                <div className="inv-drawer__empty">Chưa có nhật ký thao tác chi tiết.</div>
              ) : (
                <table className="inv-subtable">
                  <thead>
                    <tr>
                      <th>Thời gian</th>
                      <th>Hành động</th>
                      <th>Bưu cục</th>
                      <th>Nguồn</th>
                    </tr>
                  </thead>
                  <tbody>
                    {timelineEvents.map((ev, idx) => (
                      <tr key={ev.id || idx}>
                        <td>{formatDateTime(ev.occurredAt)}</td>
                        <td>{ev.eventTypeCode || ev.eventType || '---'}</td>
                        <td>{ev.locationCode || row.hubCode}</td>
                        <td>{ev.eventSource || 'SYSTEM'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
