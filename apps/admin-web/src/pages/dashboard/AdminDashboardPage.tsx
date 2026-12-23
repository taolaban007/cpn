import React, { Suspense, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Button, Card, Col, Row, Space, Tag, Typography } from 'antd';
import {
  ApartmentOutlined,
  ControlOutlined,
  EnvironmentOutlined,
  GlobalOutlined,
  ReloadOutlined,
  TeamOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import { VANMINH_COLORS, VmDataTable, VmPageHeader, VmStatCard } from '@vm/ui';

import { useAdminUsersQuery } from '../../features/auth/auth.api';
import type { AdminUserDto } from '../../features/auth/auth.types';
import {
  useConfigsQuery,
  useHubsQuery,
  useNdrReasonsQuery,
  useZonesQuery,
} from '../../features/masterdata/masterdata.api';
import { routePaths } from '../../navigation/routes';
import { useAuthStore } from '../../store/authStore';

const { Text } = Typography;

export interface RoleMixChartPoint {
  name: string;
  value: number;
}

export interface UserStatusChartPoint {
  name: string;
  value: number;
}

export interface MasterdataHealthChartPoint {
  name: string;
  active: number;
  inactive: number;
}

const AdminDashboardCharts = React.lazy(() =>
  import('./AdminDashboardCharts').then((module) => ({
    default: module.AdminDashboardCharts,
  })),
);

function uniqueUsersById(users: AdminUserDto[]): AdminUserDto[] {
  return Array.from(new Map(users.map((user) => [user.id, user])).values());
}

export function AdminDashboardPage(): React.JSX.Element {
  const accessToken = useAuthStore((state) => state.session?.tokens.accessToken ?? null);

  const opsUsersQuery = useAdminUsersQuery(accessToken, { roleGroup: 'OPS' });
  const courierUsersQuery = useAdminUsersQuery(accessToken, { roleGroup: 'SHIPPER' });
  const merchantUsersQuery = useAdminUsersQuery(accessToken, { roleGroup: 'MERCHANT' });
  const customerUsersQuery = useAdminUsersQuery(accessToken, { roleGroup: 'CUSTOMER' });
  const hubsQuery = useHubsQuery(accessToken, {});
  const zonesQuery = useZonesQuery(accessToken, {});
  const ndrReasonsQuery = useNdrReasonsQuery(accessToken, {});
  const configsQuery = useConfigsQuery(accessToken, {});

  const allUsers = useMemo(
    () =>
      uniqueUsersById([
        ...(opsUsersQuery.data ?? []),
        ...(courierUsersQuery.data ?? []),
        ...(merchantUsersQuery.data ?? []),
        ...(customerUsersQuery.data ?? []),
      ]),
    [opsUsersQuery.data, courierUsersQuery.data, merchantUsersQuery.data, customerUsersQuery.data],
  );

  const hubs = hubsQuery.data ?? [];
  const vmHubs = useMemo(() => hubs.filter((h) => h.code.startsWith('VM')), [hubs]);
  const zones = zonesQuery.data ?? [];
  const ndrReasons = ndrReasonsQuery.data ?? [];
  const configs = configsQuery.data ?? [];

  const roleMixData: RoleMixChartPoint[] = useMemo(
    () => [
      { name: 'Vận hành (Ops)', value: (opsUsersQuery.data ?? []).length },
      { name: 'Bưu tá (Shipper)', value: (courierUsersQuery.data ?? []).length },
      { name: 'Đối tác (Merchant)', value: (merchantUsersQuery.data ?? []).length },
      { name: 'Khách hàng', value: (customerUsersQuery.data ?? []).length },
    ],
    [opsUsersQuery.data, courierUsersQuery.data, merchantUsersQuery.data, customerUsersQuery.data],
  );

  const userStatusData: UserStatusChartPoint[] = useMemo(() => {
    const active = allUsers.filter((u) => u.status === 'ACTIVE').length;
    const inactive = allUsers.length - active;
    return [
      { name: 'Đang hoạt động', value: active },
      { name: 'Tạm khóa', value: inactive },
    ];
  }, [allUsers]);

  const masterdataHealthData: MasterdataHealthChartPoint[] = useMemo(
    () => [
      {
        name: 'Bưu cục / Hub',
        active: hubs.filter((h) => h.isActive).length,
        inactive: hubs.filter((h) => !h.isActive).length,
      },
      {
        name: 'Zone Vùng',
        active: zones.filter((z) => z.isActive).length,
        inactive: zones.filter((z) => !z.isActive).length,
      },
      {
        name: 'Lý do NDR',
        active: ndrReasons.filter((n) => n.isActive).length,
        inactive: ndrReasons.filter((n) => !n.isActive).length,
      },
    ],
    [hubs, zones, ndrReasons],
  );

  return (
    <Space orientation="vertical" size={24} style={{ width: '100%' }}>
      <VmPageHeader
        breadcrumb="Quản trị hệ thống • Bưu Chính Văn Minh"
        title="Tổng quan Quản trị & Danh mục Toàn quốc"
        subtitle="Kiểm soát tập trung mạng lưới 134 bưu cục/hub, tài khoản nhân sự, phân quyền và cấu hình tham số nghiệp vụ."
        extra={
          <>
            <Button
              icon={<ReloadOutlined />}
              onClick={() => {
                hubsQuery.refetch();
                zonesQuery.refetch();
                ndrReasonsQuery.refetch();
                configsQuery.refetch();
              }}
            >
              Làm mới
            </Button>
            <Link to={routePaths.masterdataHubs}>
              <Button type="primary" icon={<ApartmentOutlined />}>
                Quản lý Bưu cục
              </Button>
            </Link>
          </>
        }
      />

      <Row gutter={[16, 16]}>
        <Col xs={24} sm={12} lg={6}>
          <VmStatCard
            label="Tổng mạng lưới Bưu cục"
            value={hubs.length}
            subtitle={`${vmHubs.length} bưu cục chính thức Văn Minh (VM*)`}
            icon={<ApartmentOutlined />}
            tone="green"
          />
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <VmStatCard
            label="Tổng tài khoản hệ thống"
            value={allUsers.length}
            subtitle={`Ops: ${(opsUsersQuery.data ?? []).length} • Shipper: ${(courierUsersQuery.data ?? []).length}`}
            icon={<TeamOutlined />}
            tone="blue"
          />
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <VmStatCard
            label="Zone Vùng & Lý do NDR"
            value={`${zones.length} / ${ndrReasons.length}`}
            subtitle="Danh mục phân vùng & mã lý do sự cố"
            icon={<EnvironmentOutlined />}
            tone="amber"
          />
        </Col>
        <Col xs={24} sm={12} lg={6}>
          <VmStatCard
            label="Tham số cấu hình dịch vụ"
            value={configs.length}
            subtitle="Cước phí, SLA, chính sách vận hành"
            icon={<ControlOutlined />}
            tone="neutral"
          />
        </Col>
      </Row>

      <Suspense
        fallback={
          <Card style={{ borderRadius: 10 }}>
            <Text type="secondary">Đang tải biểu đồ phân tích hệ thống...</Text>
          </Card>
        }
      >
        <AdminDashboardCharts
          roleMixData={roleMixData}
          userStatusData={userStatusData}
          masterdataHealthData={masterdataHealthData}
        />
      </Suspense>

      <VmDataTable
        title="Danh sách Bưu cục Chính thức Bưu Chính Văn Minh"
        subtitle="Đồng bộ trực tiếp từ dữ liệu thực tế CPN Văn Minh (địa chỉ chi tiết & số điện thoại bưu cục)."
        totalBadge={vmHubs.length}
        rowKey="id"
        dataSource={vmHubs}
        toolbarExtra={
          <Space>
            <Link to={routePaths.masterdataHubNetworkMap}>
              <Button icon={<GlobalOutlined />} size="small">
                Bản đồ Geofence
              </Button>
            </Link>
            <Link to={routePaths.masterdataNdrReasons}>
              <Button icon={<WarningOutlined />} size="small">
                Lý do NDR
              </Button>
            </Link>
          </Space>
        }
        columns={[
          {
            title: 'Mã Bưu cục',
            dataIndex: 'code',
            width: 120,
            render: (code: string) => <Tag color="green" style={{ fontWeight: 600 }}>{code}</Tag>,
          },
          {
            title: 'Tên Bưu cục / Điểm giao dịch',
            dataIndex: 'name',
            render: (name: string) => <strong>{name}</strong>,
          },
          {
            title: 'Khu vực / Tỉnh',
            dataIndex: 'district',
            render: (v: string | null) => v || '—',
          },
          {
            title: 'Địa chỉ & Hotline',
            dataIndex: 'address',
            render: (addr: string | null) => {
              let parsed: Record<string, string> = {};
              try {
                parsed = JSON.parse(addr || '{}');
              } catch {
                parsed = {};
              }
              return (
                <div>
                  <div>{parsed.addressLine || addr || '—'}</div>
                  <Text type="secondary" style={{ fontSize: 12 }}>
                    SĐT: {parsed.phone || '1900 6762'}
                  </Text>
                </div>
              );
            },
          },
          {
            title: 'Trạng thái',
            dataIndex: 'isActive',
            width: 130,
            render: (active: boolean) =>
              active ? <Tag color="green">Hoạt động</Tag> : <Tag color="default">Tạm ngưng</Tag>,
          },
        ]}
      />
    </Space>
  );
}
