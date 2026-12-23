import React, { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Badge,
  Button,
  Card,
  Col,
  Row,
  Segmented,
  Space,
  Tag,
  Timeline,
  Typography,
} from 'antd';
import {
  AlertOutlined,
  ApartmentOutlined,
  ArrowRightOutlined,
  BarChartOutlined,
  CarOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  CompassOutlined,
  InboxOutlined,
  PlusOutlined,
  SafetyCertificateOutlined,
  ShopOutlined,
  WalletOutlined,
} from '@ant-design/icons';
import { VANMINH_COLORS, VM_SPACING, VmPageHeader, VmStatCard } from '@vm/ui';

import { useManifestsQuery } from '../../features/manifests/manifests.api';
import { useHubsQuery } from '../../features/masterdata/masterdata.api';
import { useNdrCasesQuery } from '../../features/ndr/ndr.api';
import { useShipmentsQuery } from '../../features/shipments/shipments.api';
import { routePaths } from '../../navigation/routes';
import { useAuthStore } from '../../store/authStore';
import { useHubScope } from '../../hooks/useHubScope';
import { isShipmentInHubScope } from '../../utils/hubScopeResolver';
import { AnalyticsDashboardPage } from './analytics/AnalyticsDashboardPage';
import { DebtAndCashflowReportPage } from '../function-groups/finance-settlement/DebtAndCashflowReportPage';

const { Text } = Typography;

export function DashboardPage(): React.JSX.Element {
  const [searchParams, setSearchParams] = useSearchParams();
  const activePanel = searchParams.get('tab') === 'reconcile' ? 'reconcile' : 'analytics';
  const session = useAuthStore((state) => state.session);
  const accessToken = session?.tokens.accessToken ?? null;
  const hubScope = useHubScope();

  const hubsQuery = useHubsQuery(accessToken, {});
  const shipmentsQuery = useShipmentsQuery(
    accessToken,
    hubScope.scopedHubCodes.length > 0 ? { hubCodes: hubScope.scopedHubCodes } : {},
    { refetchInterval: 60000 },
  );
  const manifestsQuery = useManifestsQuery(accessToken);
  const ndrQuery = useNdrCasesQuery(accessToken);

  const rawShipments = useMemo(() => {
    const data = shipmentsQuery.data ?? [];
    if (hubScope.isAllSystem || hubScope.scopedHubCodes.length === 0) return data;
    return data.filter((s) => isShipmentInHubScope(s, hubScope.scopedHubCodes));
  }, [shipmentsQuery.data, hubScope.isAllSystem, hubScope.scopedHubCodes]);

  const rawManifests = manifestsQuery.data ?? [];
  const rawNdrCases = ndrQuery.data ?? [];
  const vmHubCount = useMemo(
    () => (hubsQuery.data ?? []).filter((h) => h.code.startsWith('VM')).length,
    [hubsQuery.data],
  );

  const metrics = useMemo(() => {
    const total = rawShipments.length;
    const delivered = rawShipments.filter((s) => s.currentStatus === 'DELIVERED').length;
    const inTransit = rawShipments.filter(
      (s) =>
        s.currentStatus === 'IN_TRANSIT' ||
        s.currentStatus === 'SCAN_INBOUND' ||
        s.currentStatus === 'TASK_ASSIGNED',
    ).length;
    const incidents = rawShipments.filter(
      (s) =>
        s.currentStatus === 'NDR_CREATED' ||
        s.currentStatus === 'EXCEPTION' ||
        s.currentStatus === 'DELIVERY_FAILED',
    ).length;
    const dispatchedManifests = rawManifests.filter((m) => m.status === 'SEALED' || m.status === 'RECEIVED').length;
    const linehaulRate = rawManifests.length > 0 ? Math.round((dispatchedManifests / rawManifests.length) * 100) : 100;
    const successRate = total > 0 ? Number(((delivered / total) * 100).toFixed(1)) : 0;

    return {
      total,
      delivered,
      inTransit,
      incidents,
      dispatchedManifests,
      totalManifests: rawManifests.length,
      linehaulRate,
      successRate,
    };
  }, [rawShipments, rawManifests]);

  const modules = useMemo(
    () => [
      {
        title: 'Vận hành Bưu cục & Quầy',
        tag: 'BƯU CỤC',
        tagColor: 'green',
        icon: <ShopOutlined />,
        desc: 'Tiếp nhận bưu gửi tại quầy, quét mã vạch In/Outbound, kiểm kê tồn kho và chốt ca.',
        links: [
          { label: 'Tạo vận đơn', to: routePaths.branchBusinessOrderCreate },
          { label: 'Quản lý vận đơn', to: routePaths.shipments },
          { label: 'Kiểm kê kho', to: routePaths.opsMetricsDeadlineInventory },
          { label: 'Chốt ca', to: routePaths.branchBusinessShiftClosing },
        ],
      },
      {
        title: 'Báo cáo & Chỉ số Vận hành',
        tag: 'KPI BÁO CÁO',
        tagColor: 'blue',
        icon: <BarChartOutlined />,
        desc: 'Toàn cảnh sản lượng từng bưu cục Văn Minh, dòng tiền COD 6 cấp và cảnh báo SLA.',
        links: [
          { label: 'Báo cáo Ban Giám đốc', to: routePaths.analyticsDashboard },
          { label: 'Công nợ & COD 6 cấp', to: routePaths.comingSoonDebtReport },
          { label: 'Báo cáo Vận hành', to: routePaths.opsMetricsReport },
        ],
      },
      {
        title: 'Điều phối & Trung chuyển',
        tag: 'ĐIỀU PHỐI',
        tagColor: 'cyan',
        icon: <CarOutlined />,
        desc: 'Phân công thu gom, chia tuyến phát bưu tá, niêm phong bao tải và chuyến xe tải trục.',
        links: [
          { label: 'Điều phối phát', to: routePaths.operationsPlatformDeliveryDispatch },
          { label: 'Điều phối lấy', to: routePaths.operationsPlatformPickupDispatch },
          { label: 'Tem bao tải', to: routePaths.linehaulBagLabelManagement },
        ],
      },
      {
        title: 'Chất lượng, Sự cố & CSKH',
        tag: 'GIÁM ĐỊNH',
        tagColor: 'orange',
        icon: <SafetyCertificateOutlined />,
        desc: 'Xử lý giao thất bại NDR, hàng chuyển hoàn, tra soát đơn lạc và khiếu nại bồi thường.',
        links: [
          { label: 'Xử lý NDR', to: routePaths.ndr },
          { label: 'CSKH & Khiếu nại', to: routePaths.customerServiceTickets },
          { label: 'Hồ sơ đền bù', to: routePaths.claimsLiabilityManagement },
        ],
      },
    ],
    [],
  );

  const activityItems = useMemo(
    () => [
      {
        color: 'red',
        content: (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <Space size={VM_SPACING.tight}>
              <Tag color="red" style={{ margin: 0 }}>Khẩn cấp</Tag>
              <Text type="secondary" style={{ fontSize: 12 }}>10 phút trước</Text>
            </Space>
            <Text strong>Kiểm soát kẹp chì Seal xe tải trục Bắc – Nam</Text>
            <Text type="secondary" style={{ fontSize: 12.5 }}>
              Yêu cầu 100% bưu cục xuất bến kiểm tra khớp mã seal trước khi cấp lệnh xe rời kho.
            </Text>
          </div>
        ),
      },
      {
        color: 'orange',
        content: (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <Space size={VM_SPACING.tight}>
              <Tag color="orange" style={{ margin: 0 }}>Điều độ xe</Tag>
              <Text type="secondary" style={{ fontSize: 12 }}>45 phút trước</Text>
            </Space>
            <Text strong>Tăng cường 2 xe linehaul khung 18:30</Text>
            <Text type="secondary" style={{ fontSize: 12.5 }}>
              Sản lượng gom đơn tăng 28%, điều động thêm xe tải hỗ trợ tuyến Hà Nội – Vinh – Đà Nẵng.
            </Text>
          </div>
        ),
      },
      {
        color: 'green',
        content: (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <Space size={VM_SPACING.tight}>
              <Tag color="green" style={{ margin: 0 }}>Ca trực</Tag>
              <Text type="secondary" style={{ fontSize: 12 }}>Hôm nay 07:15</Text>
            </Space>
            <Text strong>Chốt ca &amp; Kiểm kê tồn kho lúc 14:00</Text>
            <Text type="secondary" style={{ fontSize: 12.5 }}>
              Hoàn tất quét kiểm kê tồn kho trên hệ thống trước khi ký biên bản bàn giao ca.
            </Text>
          </div>
        ),
      },
    ],
    [],
  );

  return (
    <div style={{ padding: VM_SPACING.wide, background: VANMINH_COLORS.bgLayout, minHeight: '100%' }}>
      <Space orientation="vertical" size={VM_SPACING.wide} style={{ width: '100%' }}>
        {/* 1. Page Header (24px outer separation) */}
        <VmPageHeader
          breadcrumb="Bưu Chính Văn Minh • Trung tâm Điều hành"
          title="Tổng quan Vận hành Toàn mạng lưới"
          subtitle={`Phạm vi: ${hubScope.primaryHub?.name || 'Trụ sở Điều hành Bưu Chính Văn Minh (Toàn quốc)'} • ${vmHubCount || 88} bưu cục chính thức đang hoạt động.`}
          badge={
            <Tag color="green" icon={<ClockCircleOutlined />} style={{ fontWeight: 600 }}>
              CA SÁNG 06:00 – 14:00
            </Tag>
          }
          extra={
            <>
              <Link to={routePaths.opsMetricsDeadlineInventory}>
                <Button icon={<InboxOutlined />}>Kiểm kê kho</Button>
              </Link>
              <Link to={routePaths.analyticsDashboard}>
                <Button icon={<BarChartOutlined />}>Báo cáo Sếp Tổng</Button>
              </Link>
              <Link to={routePaths.branchBusinessOrderCreate}>
                <Button type="primary" icon={<PlusOutlined />}>
                  Tạo vận đơn
                </Button>
              </Link>
            </>
          }
        />

        {/* 2. 4-Column KPI Row (16px sibling gutter) */}
        <Row gutter={[VM_SPACING.standard, VM_SPACING.standard]}>
          <Col xs={24} sm={12} xl={6}>
            <VmStatCard
              label="Bưu gửi hệ thống"
              value={metrics.total.toLocaleString('vi-VN')}
              trendLabel={`${metrics.inTransit} đang chuyển`}
              subtitle="Tổng sản lượng trong phạm vi giám sát"
              icon={<InboxOutlined />}
              tone="green"
            />
          </Col>
          <Col xs={24} sm={12} xl={6}>
            <VmStatCard
              label="Linehaul xuất bến"
              value={`${metrics.linehaulRate}%`}
              trendLabel={`${metrics.dispatchedManifests}/${metrics.totalManifests || 1} chuyến`}
              subtitle="Tỷ lệ bao tải & bảng kê trung chuyển"
              icon={<CarOutlined />}
              tone="blue"
            />
          </Col>
          <Col xs={24} sm={12} xl={6}>
            <VmStatCard
              label="Tỷ lệ phát đạt SLA"
              value={`${metrics.successRate}%`}
              trendLabel={`${metrics.delivered} đơn thành công`}
              subtitle="Tỷ lệ giao hoàn tất toàn mạng lưới"
              icon={<CheckCircleOutlined />}
              tone="green"
            />
          </Col>
          <Col xs={24} sm={12} xl={6}>
            <VmStatCard
              label="Sự cố cần can thiệp"
              value={metrics.incidents}
              trendLabel={`${rawNdrCases.length || metrics.incidents} đơn NDR`}
              subtitle="Giao thất bại, chờ hoàn hoặc cần tra soát"
              icon={<AlertOutlined />}
              tone="red"
            />
          </Col>
        </Row>

        {/* 3. Asymmetric 16 / 8 AntD Multipurpose Main Grid (24px gutter) */}
        <Row gutter={[VM_SPACING.wide, VM_SPACING.wide]}>
          <Col xs={24} xl={16}>
            <Card
              title="Phân hệ Tác nghiệp Nhanh"
              extra={
                <Link to={routePaths.masterdataHubNetworkMap}>
                  <Button type="link" icon={<CompassOutlined />} size="small">
                    Bản đồ Mạng lưới Hub
                  </Button>
                </Link>
              }
              style={{ borderRadius: 12, borderColor: VANMINH_COLORS.border, height: '100%' }}
            >
              <Row gutter={[VM_SPACING.standard, VM_SPACING.standard]}>
                {modules.map((mod) => (
                  <Col xs={24} md={12} key={mod.title}>
                    <Card
                      size="small"
                      style={{
                        borderRadius: 10,
                        borderColor: VANMINH_COLORS.border,
                        background: VANMINH_COLORS.bgSubtle,
                        height: '100%',
                      }}
                      styles={{ body: { padding: VM_SPACING.standard } }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: VM_SPACING.tight }}>
                        <Space size={VM_SPACING.tight}>
                          <span style={{ color: VANMINH_COLORS.primary, fontSize: 16 }}>{mod.icon}</span>
                          <Text strong style={{ fontSize: 14.5 }}>{mod.title}</Text>
                        </Space>
                        <Tag color={mod.tagColor} style={{ margin: 0, fontSize: 11 }}>{mod.tag}</Tag>
                      </div>
                      <Text type="secondary" style={{ display: 'block', fontSize: 12.5, marginBottom: 12 }}>
                        {mod.desc}
                      </Text>
                      <Space size={VM_SPACING.tight} wrap>
                        {mod.links.map((lnk) => (
                          <Link key={lnk.to} to={lnk.to}>
                            <Button size="small" icon={<ArrowRightOutlined />} iconPlacement="end">
                              {lnk.label}
                            </Button>
                          </Link>
                        ))}
                      </Space>
                    </Card>
                  </Col>
                ))}
              </Row>
            </Card>
          </Col>

          <Col xs={24} xl={8}>
            <Card
              title={
                <Space size={VM_SPACING.tight}>
                  <span>Thông báo &amp; Lệnh Điều phối</span>
                  <Badge count={activityItems.length} style={{ backgroundColor: VANMINH_COLORS.primary }} />
                </Space>
              }
              style={{ borderRadius: 12, borderColor: VANMINH_COLORS.border, height: '100%' }}
            >
              <Timeline items={activityItems} />
            </Card>
          </Col>
        </Row>

        {/* 4. Integrated Executive Reports & 6-Level COD Cashflow */}
        <Card
          size="small"
          style={{ borderRadius: 12, borderColor: VANMINH_COLORS.border }}
          styles={{ body: { padding: `${VM_SPACING.tight}px ${VM_SPACING.standard}px` } }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: VM_SPACING.tight }}>
            <Space size={VM_SPACING.tight}>
              <ApartmentOutlined style={{ color: VANMINH_COLORS.primary }} />
              <Text strong>Báo cáo Điều hành Nhúng trực tiếp</Text>
            </Space>
            <Segmented
              value={activePanel}
              onChange={(val) => setSearchParams(val === 'reconcile' ? { tab: 'reconcile' } : {})}
              options={[
                { label: <span><BarChartOutlined /> Báo cáo Ban Giám đốc</span>, value: 'analytics' },
                { label: <span><WalletOutlined /> Công nợ &amp; Nộp tiền COD 6 cấp</span>, value: 'reconcile' },
              ]}
            />
          </div>
        </Card>

        <div style={{ margin: `-${VM_SPACING.wide}px` }}>
          {activePanel === 'reconcile' ? <DebtAndCashflowReportPage /> : <AnalyticsDashboardPage />}
        </div>
      </Space>
    </div>
  );
}
