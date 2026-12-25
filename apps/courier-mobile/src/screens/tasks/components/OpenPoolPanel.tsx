import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

import { Card } from '../../../components/ui/Card';
import { tasksApi } from '../../../features/tasks/tasks.api';
import { useOpenPoolTasksQuery } from '../../../features/tasks/tasks.queries';
import type { OpenPoolTaskItemDto } from '../../../features/tasks/tasks.types';
import { theme } from '../../../theme';

interface OpenPoolPanelProps {
  accessToken: string | null;
  courierId: string;
  onClaimedSuccess: (taskId: string) => void;
}

function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')}đ`;
}

function formatSlaTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Trong ca';
  return date.toLocaleTimeString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function OpenPoolPanel({
  accessToken,
  courierId,
  onClaimedSuccess,
}: OpenPoolPanelProps): React.JSX.Element {
  const [poolTypeFilter, setPoolTypeFilter] = useState<'ALL' | 'PICKUP' | 'DELIVERY'>('ALL');
  const [claimingTaskId, setClaimingTaskId] = useState<string | null>(null);
  const [feedbackBanner, setFeedbackBanner] = useState<{
    tone: 'success' | 'error';
    message: string;
  } | null>(null);

  const poolQuery = useOpenPoolTasksQuery({
    accessToken,
    courierId,
    taskType: poolTypeFilter,
    enabled: Boolean(accessToken && courierId),
  });

  const courierLoad = poolQuery.data?.courierLoad;
  const items = useMemo(() => poolQuery.data?.items ?? [], [poolQuery.data]);

  const loadPercent = useMemo(() => {
    if (!courierLoad || courierLoad.maxActiveTasks <= 0) return 0;
    return Math.min(100, Math.round((courierLoad.activeTaskCount / courierLoad.maxActiveTasks) * 100));
  }, [courierLoad]);

  const handleClaim = async (item: OpenPoolTaskItemDto) => {
    if (!accessToken || !courierId) return;
    if (courierLoad && !courierLoad.canClaimMore) {
      Alert.alert(
        'Chạm giới hạn tải trong ca',
        courierLoad.blockReason || 'Vui lòng hoàn tất bớt đơn đang giữ trước khi nhận thêm.',
      );
      return;
    }

    setClaimingTaskId(item.task.id);
    setFeedbackBanner(null);
    try {
      const idempotencyKey = `pool-claim-${item.task.id}-${courierId}-${Date.now()}`;
      await tasksApi.claimTaskFromPool(accessToken, {
        taskId: item.task.id,
        courierId,
        idempotencyKey,
        hubCode: item.hubCode,
      });
      setFeedbackBanner({
        tone: 'success',
        message: `Đã nhận đơn ${item.shipmentCode || item.task.taskCode} (+${formatVnd(item.estimatedIncomeVnd)}). Đã chuyển vào mục Nhiệm vụ của tôi.`,
      });
      await poolQuery.refetch();
      onClaimedSuccess(item.task.id);
    } catch (error) {
      const msg =
        error instanceof Error
          ? error.message
          : 'Không thể nhận chuyến lúc này (có thể tài xế khác vừa nhận trước).';
      setFeedbackBanner({
        tone: 'error',
        message: msg,
      });
      void poolQuery.refetch();
    } finally {
      setClaimingTaskId(null);
    }
  };

  return (
    <View style={styles.container}>
      {/* Policy & Courier Load Card */}
      <Card style={styles.loadCard}>
        <View style={styles.loadHeader}>
          <View style={styles.loadTitleWrap}>
            <Ionicons name="flash-outline" size={16} color="#00674B" />
            <Text style={styles.loadTitle}>Nhận thêm đơn tăng thu nhập</Text>
          </View>
          <View style={styles.quotaPill}>
            <Text style={styles.quotaPillText}>
              {courierLoad
                ? `${courierLoad.activeTaskCount}/${courierLoad.maxActiveTasks} đơn`
                : 'Đang tải...'}
            </Text>
          </View>
        </View>

        <Text style={styles.policyNote}>
          Đơn ưu tiên do Điều phối phân công để đảm bảo tiến độ. Bạn có thể tự chọn nhận thêm đơn mở phù hợp tuyến &amp; ca làm để tăng thu nhập — hoàn toàn tự nguyện, không ép chỉ tiêu.
        </Text>

        {courierLoad ? (
          <>
            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  {
                    width: `${loadPercent}%`,
                    backgroundColor: courierLoad.canClaimMore ? '#00674B' : '#D4483A',
                  },
                ]}
              />
            </View>
            <View style={styles.loadMetaRow}>
              <Text style={styles.loadMetaText}>
                Hub phạm vi:{' '}
                <Text style={styles.loadMetaStrong}>
                  {courierLoad.eligibleHubCodes.length > 0
                    ? courierLoad.eligibleHubCodes.join(', ')
                    : 'Toàn tuyến được cấp quyền'}
                </Text>
              </Text>
              <Text style={styles.loadMetaText}>
                COD trần:{' '}
                <Text style={styles.loadMetaStrong}>
                  {Math.round(courierLoad.maxCodLimitVnd / 1_000_000)}tr
                </Text>
              </Text>
            </View>
            {courierLoad.blockReason ? (
              <View style={styles.blockWarning}>
                <Ionicons name="alert-circle" size={15} color="#B9392A" />
                <Text style={styles.blockWarningText}>{courierLoad.blockReason}</Text>
              </View>
            ) : null}
          </>
        ) : null}
      </Card>

      {/* Pool Type Filter Chips */}
      <View style={styles.filterRow}>
        {(
          [
            { key: 'ALL', label: 'Tất cả đơn mở' },
            { key: 'PICKUP', label: 'Đơn lấy hàng' },
            { key: 'DELIVERY', label: 'Đơn giao hàng' },
          ] as const
        ).map((tab) => {
          const active = poolTypeFilter === tab.key;
          return (
            <Pressable
              key={tab.key}
              onPress={() => setPoolTypeFilter(tab.key)}
              style={[styles.filterChip, active && styles.filterChipActive]}
            >
              <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {feedbackBanner ? (
        <View
          style={[
            styles.feedbackBox,
            feedbackBanner.tone === 'success' ? styles.feedbackSuccess : styles.feedbackError,
          ]}
        >
          <Ionicons
            name={feedbackBanner.tone === 'success' ? 'checkmark-circle' : 'alert-circle'}
            size={16}
            color={feedbackBanner.tone === 'success' ? '#058464' : '#B9392A'}
          />
          <Text
            style={[
              styles.feedbackText,
              { color: feedbackBanner.tone === 'success' ? '#058464' : '#B9392A' },
            ]}
          >
            {feedbackBanner.message}
          </Text>
        </View>
      ) : null}

      {poolQuery.isLoading ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={theme.colors.primary} />
          <Text style={styles.stateText}>Đang quét chuyến mở phù hợp hub &amp; ca...</Text>
        </View>
      ) : null}

      {!poolQuery.isLoading && items.length === 0 ? (
        <Card style={styles.emptyCard}>
          <Ionicons name="checkmark-done-circle-outline" size={32} color="#00674B" />
          <Text style={styles.emptyTitle}>Hiện chưa có đơn mở trong khu vực</Text>
          <Text style={styles.emptySubtitle}>
            Hệ thống chỉ hiển thị đơn phù hợp bưu cục/tuyến của bạn và tự động ẩn các đơn đang xử lý sự cố hoặc chờ in lại tem.
          </Text>
          <Pressable onPress={() => void poolQuery.refetch()} style={styles.refreshBtn}>
            <Ionicons name="refresh" size={14} color="#00674B" />
            <Text style={styles.refreshBtnText}>Tải lại đơn mở</Text>
          </Pressable>
        </Card>
      ) : null}

      {items.map((item) => {
        const isPickup = item.taskType === 'PICKUP';
        const isClaiming = claimingTaskId === item.task.id;
        const canClaim = !isClaiming && (courierLoad ? courierLoad.canClaimMore : true);

        return (
          <Card key={item.task.id} style={styles.poolItemCard}>
            <View style={styles.cardTopRow}>
              <View style={styles.cardBadges}>
                <View
                  style={[
                    styles.typeBadge,
                    isPickup ? styles.pickupBadge : styles.deliveryBadge,
                  ]}
                >
                  <Ionicons
                    name={isPickup ? 'cube-outline' : 'bicycle-outline'}
                    size={12}
                    color={isPickup ? '#8A5A00' : '#00674B'}
                  />
                  <Text
                    style={[
                      styles.typeBadgeText,
                      { color: isPickup ? '#8A5A00' : '#00674B' },
                    ]}
                  >
                    {isPickup ? 'LẤY HÀNG' : 'GIAO HÀNG'}
                  </Text>
                </View>
                {item.hubCode ? (
                  <View style={styles.hubBadge}>
                    <Text style={styles.hubBadgeText}>{item.hubCode}</Text>
                  </View>
                ) : null}
              </View>

              <View style={styles.incomePill}>
                <Text style={styles.incomeLabel}>Thu nhập dự kiến</Text>
                <Text style={styles.incomeValue}>+{formatVnd(item.estimatedIncomeVnd)}</Text>
              </View>
            </View>

            <Text style={styles.shipmentCodeText}>
              {item.shipmentCode || item.task.taskCode}
            </Text>

            <View style={styles.infoLine}>
              <Ionicons name="person-outline" size={14} color="#5B716C" />
              <Text style={styles.infoText} numberOfLines={1}>
                {item.contactName}
                {item.contactPhone ? ` • ${item.contactPhone}` : ''}
              </Text>
            </View>

            <View style={styles.infoLine}>
              <Ionicons name="location-outline" size={14} color="#00674B" />
              <Text style={styles.infoText} numberOfLines={2}>
                {item.address}
              </Text>
            </View>

            <View style={styles.metricsRow}>
              <View style={styles.metricChip}>
                <Ionicons name="navigate-outline" size={12} color="#3D5553" />
                <Text style={styles.metricChipText}>~{item.distanceKm} km</Text>
              </View>
              <View style={styles.metricChip}>
                <Ionicons name="layers-outline" size={12} color="#3D5553" />
                <Text style={styles.metricChipText}>
                  {item.parcelCount} kiện • {item.weightKg} kg
                </Text>
              </View>
              {item.codAmountVnd > 0 ? (
                <View style={[styles.metricChip, styles.codChip]}>
                  <Ionicons name="cash-outline" size={12} color="#8A5A00" />
                  <Text style={[styles.metricChipText, { color: '#8A5A00', fontWeight: '700' }]}>
                    COD {formatVnd(item.codAmountVnd)}
                  </Text>
                </View>
              ) : null}
              <View style={styles.metricChip}>
                <Ionicons name="time-outline" size={12} color="#3D5553" />
                <Text style={styles.metricChipText}>SLA {formatSlaTime(item.slaDeadline)}</Text>
              </View>
            </View>

            <Pressable
              disabled={!canClaim}
              onPress={() => void handleClaim(item)}
              style={({ pressed }) => [
                styles.claimButton,
                !canClaim && styles.claimButtonDisabled,
                pressed && canClaim && styles.claimButtonPressed,
              ]}
            >
              {isClaiming ? (
                <ActivityIndicator size="small" color="#182F32" />
              ) : (
                <>
                  <Ionicons name="hand-right-outline" size={16} color="#182F32" />
                  <Text style={styles.claimButtonText}>
                    Nhận đơn này (+{formatVnd(item.estimatedIncomeVnd)})
                  </Text>
                </>
              )}
            </Pressable>
          </Card>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 12,
  },
  loadCard: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E4EAE7',
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 8,
  },
  loadHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  loadTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  loadTitle: {
    fontSize: 14.5,
    fontWeight: '700',
    color: '#182F32',
  },
  quotaPill: {
    backgroundColor: '#E7F4EE',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  quotaPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#00674B',
  },
  policyNote: {
    fontSize: 12,
    color: '#5B716C',
    lineHeight: 17,
  },
  progressTrack: {
    height: 6,
    borderRadius: 999,
    backgroundColor: '#E4EAE7',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  loadMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  loadMetaText: {
    fontSize: 11.5,
    color: '#5B716C',
  },
  loadMetaStrong: {
    fontWeight: '700',
    color: '#182F32',
  },
  blockWarning: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFE6E1',
    padding: 8,
    borderRadius: 8,
  },
  blockWarningText: {
    flex: 1,
    fontSize: 12,
    color: '#B9392A',
    fontWeight: '600',
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E4EAE7',
  },
  filterChipActive: {
    backgroundColor: '#00674B',
    borderColor: '#00674B',
  },
  filterChipText: {
    fontSize: 12.5,
    fontWeight: '600',
    color: '#3D5553',
  },
  filterChipTextActive: {
    color: '#FFFFFF',
  },
  feedbackBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 10,
  },
  feedbackSuccess: {
    backgroundColor: '#E0F4EB',
  },
  feedbackError: {
    backgroundColor: '#FFE6E1',
  },
  feedbackText: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
  },
  centered: {
    alignItems: 'center',
    paddingVertical: 28,
    gap: 8,
  },
  stateText: {
    fontSize: 13,
    color: '#5B716C',
  },
  emptyCard: {
    alignItems: 'center',
    padding: 20,
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderColor: '#E4EAE7',
    borderWidth: 1,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#182F32',
  },
  emptySubtitle: {
    fontSize: 12.5,
    color: '#5B716C',
    textAlign: 'center',
    lineHeight: 18,
  },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#E7F4EE',
    marginTop: 4,
  },
  refreshBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#00674B',
  },
  poolItemCard: {
    backgroundColor: '#FFFFFF',
    borderColor: '#E4EAE7',
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 8,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardBadges: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  typeBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  pickupBadge: {
    backgroundColor: '#FFF1CC',
  },
  deliveryBadge: {
    backgroundColor: '#E7F4EE',
  },
  typeBadgeText: {
    fontSize: 11,
    fontWeight: '800',
  },
  hubBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: '#F4F7F6',
    borderWidth: 1,
    borderColor: '#E4EAE7',
  },
  hubBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#3D5553',
  },
  incomePill: {
    alignItems: 'flex-end',
  },
  incomeLabel: {
    fontSize: 10.5,
    color: '#5B716C',
  },
  incomeValue: {
    fontSize: 15,
    fontWeight: '800',
    color: '#00674B',
  },
  shipmentCodeText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#182F32',
  },
  infoLine: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 6,
  },
  infoText: {
    flex: 1,
    fontSize: 12.5,
    color: '#3D5553',
    lineHeight: 18,
  },
  metricsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 2,
  },
  metricChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: '#F4F7F6',
  },
  codChip: {
    backgroundColor: '#FFF1CC',
  },
  metricChipText: {
    fontSize: 11.5,
    color: '#3D5553',
    fontWeight: '600',
  },
  claimButton: {
    marginTop: 4,
    height: 42,
    borderRadius: 10,
    backgroundColor: '#FFDB4D',
    borderWidth: 1,
    borderColor: '#F5CB25',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  claimButtonDisabled: {
    opacity: 0.5,
  },
  claimButtonPressed: {
    backgroundColor: '#F5CB25',
  },
  claimButtonText: {
    fontSize: 13.5,
    fontWeight: '800',
    color: '#182F32',
  },
});
