import React, { useEffect, useMemo, useState } from 'react';
import {
  BrowserRouter,
  MemoryRouter,
  Navigate,
  Outlet,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { Avatar, Button, Layout, Menu, Space, Tag, Typography } from 'antd';
import type { MenuProps } from 'antd';
import {
  ApartmentOutlined,
  AppstoreOutlined,
  AuditOutlined,
  CarOutlined,
  ControlOutlined,
  DashboardOutlined,
  EnvironmentOutlined,
  FileProtectOutlined,
  GlobalOutlined,
  LogoutOutlined,
  MenuFoldOutlined,
  MenuUnfoldOutlined,
  PlusOutlined,
  RobotOutlined,
  SafetyCertificateOutlined,
  SearchOutlined,
  ShopOutlined,
  TeamOutlined,
  UserOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import { VANMINH_COLORS, VmCommandPalette, type VmCommandItem } from '@vm/ui';

import { useLogoutMutation } from '../features/auth/auth.api';
import { hasAdminRole } from '../features/auth/auth.roles';
import { getStoredAuthSession } from '../features/auth/auth.session';
import { routePaths } from '../navigation/routes';
import { useAuthStore } from '../store/authStore';
import { NexusBrandLogo } from './NexusBrandLogo';
import { AdminAuditLogPage } from '../pages/audit/AdminAuditLogPage';
import { AiModelsMonitoringPage } from '../pages/ai-monitoring/AiModelsMonitoringPage';
import { LoginPage } from '../pages/auth/LoginPage';
import { AdminDashboardPage } from '../pages/dashboard/AdminDashboardPage';
import { ConfigManagementPage } from '../pages/masterdata/ConfigManagementPage';
import { HubManagementPage } from '../pages/masterdata/HubManagementPage';
import { AdminHubGeofenceMapPage } from '../pages/masterdata/AdminHubGeofenceMapPage';
import { NdrReasonManagementPage } from '../pages/masterdata/NdrReasonManagementPage';
import { ZoneManagementPage } from '../pages/masterdata/ZoneManagementPage';
import { PolicyManagementPage } from '../pages/policies/PolicyManagementPage';
import { CourierPermissionMatrixPage } from '../pages/permissions/CourierPermissionMatrixPage';
import { OpsPermissionMatrixPage } from '../pages/permissions/OpsPermissionMatrixPage';

import { CustomerUsersPage } from '../pages/users/CustomerUsersPage';
import { MerchantUsersPage } from '../pages/users/MerchantUsersPage';
import { OpsUsersPage } from '../pages/users/OpsUsersPage';
import { ShipperUsersPage } from '../pages/users/ShipperUsersPage';

const ADMIN_ACTIVE_ROUTE_KEY = 'nexus_admin_active_route';
const isTestEnv = Boolean(import.meta.env.TEST || import.meta.env.MODE === 'test');

function resolveInitialAdminRoute(): string {
  if (typeof window === 'undefined') {
    return routePaths.dashboard;
  }
  if (isTestEnv) {
    const testPath = window.location.pathname;
    if (testPath && testPath !== '/') {
      return testPath + window.location.search;
    }
    return routePaths.dashboard;
  }
  try {
    const session = getStoredAuthSession();
    if (!session?.tokens?.accessToken) {
      return routePaths.login;
    }
    const saved = sessionStorage.getItem(ADMIN_ACTIVE_ROUTE_KEY);
    if (saved && (saved.startsWith('/app') || saved === routePaths.dashboard)) {
      return saved;
    }
    return routePaths.dashboard;
  } catch {
    return routePaths.dashboard;
  }
}

function AdminRoutePersistenceSync(): null {
  const location = useLocation();

  useEffect(() => {
    if (isTestEnv || typeof window === 'undefined') {
      return;
    }
    if (location.pathname.startsWith('/app')) {
      try {
        sessionStorage.setItem(ADMIN_ACTIVE_ROUTE_KEY, location.pathname + location.search);
      } catch {}
    }
    // Mask browser address bar so it never exposes /app/ or internal admin routes
    if (window.location.pathname !== '/' && window.location.pathname !== routePaths.login) {
      try {
        window.history.replaceState(null, '', '/');
      } catch {}
    }
  }, [location.pathname, location.search]);

  return null;
}

function AdminGuard(): React.JSX.Element {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const session = useAuthStore((state) => state.session);
  const status = useAuthStore((state) => state.status);
  const location = useLocation();

  if (status === 'restoring' || (!isAuthenticated && getStoredAuthSession())) {
    return <div className="admin-route-loading">Đang khôi phục phiên đăng nhập...</div>;
  }

  if (!isAuthenticated) {
    return <Navigate to={routePaths.login} replace state={{ from: location }} />;
  }

  if (!hasAdminRole(session)) {
    return <Navigate to={routePaths.login} replace />;
  }

  return <Outlet />;
}

const { Header, Sider, Content } = Layout;
const { Text } = Typography;

function AdminLayout(): React.JSX.Element {
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const session = useAuthStore((state) => state.session);
  const accessToken = session?.tokens.accessToken ?? null;
  const logoutMutation = useLogoutMutation(accessToken);

  const menuItems: MenuProps['items'] = useMemo(
    () => [
      {
        type: 'group',
        label: collapsed ? '' : 'Tổng quan & Danh mục',
        children: [
          { key: routePaths.dashboard, icon: <DashboardOutlined />, label: 'Tổng quan hệ thống' },
          { key: routePaths.masterdataHubNetworkMap, icon: <GlobalOutlined />, label: 'Bản đồ Mạng lưới & Hub' },
          { key: routePaths.masterdataHubs, icon: <ApartmentOutlined />, label: 'Quản lý Bưu cục & 3 Miền' },
          { key: routePaths.masterdataZones, icon: <EnvironmentOutlined />, label: 'Quản lý Zone Vùng' },
          { key: routePaths.masterdataNdrReasons, icon: <WarningOutlined />, label: 'Lý do lỗi NDR' },
          { key: routePaths.masterdataConfigs, icon: <ControlOutlined />, label: 'Cấu hình tham số' },
          { key: routePaths.policies, icon: <FileProtectOutlined />, label: 'Điều khoản & Chính sách' },
          { key: routePaths.aiModels, icon: <RobotOutlined />, label: 'Giám sát Model AI' },
        ],
      },
      {
        type: 'group',
        label: collapsed ? '' : 'Tài khoản & Phân quyền',
        children: [
          { key: routePaths.opsUsers, icon: <TeamOutlined />, label: 'Tài khoản Vận hành (Ops)' },
          { key: routePaths.shipperUsers, icon: <CarOutlined />, label: 'Tài khoản Bưu tá (Shipper)' },
          { key: routePaths.merchantUsers, icon: <ShopOutlined />, label: 'Tài khoản Đối tác (Merchant)' },
          { key: routePaths.customerUsers, icon: <UserOutlined />, label: 'Tài khoản Khách hàng' },
          { key: routePaths.courierPermissions, icon: <SafetyCertificateOutlined />, label: 'Phân quyền Mobile' },
          { key: routePaths.opsPermissions, icon: <AppstoreOutlined />, label: 'Phân quyền Điều hành' },
          { key: routePaths.auditLogs, icon: <AuditOutlined />, label: 'Nhật ký Audit Log' },
        ],
      },
    ],
    [collapsed],
  );

  const onLogout = async () => {
    try {
      sessionStorage.removeItem(ADMIN_ACTIVE_ROUTE_KEY);
    } catch {}
    await logoutMutation.mutateAsync();
    navigate(routePaths.login, { replace: true });
  };

  return (
    <Layout style={{ minHeight: '100vh', background: VANMINH_COLORS.bgLayout }}>
      <Sider
        width={252}
        collapsedWidth={72}
        collapsible
        trigger={null}
        collapsed={collapsed}
        style={{
          background: VANMINH_COLORS.bgContainer,
          borderRight: `1px solid ${VANMINH_COLORS.border}`,
          position: 'sticky',
          top: 0,
          height: '100vh',
          overflowY: 'auto',
        }}
      >
        <div
          style={{
            height: 58,
            display: 'flex',
            alignItems: 'center',
            justifyContent: collapsed ? 'center' : 'flex-start',
            padding: collapsed ? '0 12px' : '0 16px',
          }}
        >
          <NexusBrandLogo size={32} portal="admin" showLabel={!collapsed} />
        </div>

        {!collapsed && (
          <div style={{ padding: '4px 12px 10px', display: 'grid', gap: 10 }}>
            <Button
              block
              className="vm-cta-yellow"
              icon={<PlusOutlined />}
              style={{ height: 40 }}
              onClick={() => navigate(routePaths.masterdataHubs)}
            >
              Quản lý Bưu cục
            </Button>
            <Button
              block
              onClick={() => setCmdOpen(true)}
              style={{
                height: 36,
                background: VANMINH_COLORS.bgLayout,
                borderColor: VANMINH_COLORS.border,
                color: VANMINH_COLORS.textMuted,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0 10px',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
                <SearchOutlined /> Tìm chức năng
              </span>
              <Tag style={{ margin: 0, fontSize: 11, background: '#FFFFFF', borderColor: VANMINH_COLORS.border }}>/</Tag>
            </Button>
          </div>
        )}

        <Menu
          mode="inline"
          selectedKeys={[location.pathname]}
          items={menuItems}
          onClick={({ key }) => navigate(key)}
          style={{ borderRight: 0, padding: '4px 6px 16px' }}
        />
      </Sider>

      <Layout style={{ background: VANMINH_COLORS.bgLayout }}>
        <Header
          style={{
            background: VANMINH_COLORS.bgContainer,
            borderBottom: `1px solid ${VANMINH_COLORS.border}`,
            padding: '0 24px',
            height: 58,
            lineHeight: '58px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            position: 'sticky',
            top: 0,
            zIndex: 20,
          }}
        >
          <Space size={12}>
            <Button
              type="text"
              icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
              onClick={() => setCollapsed((c) => !c)}
            />
            <Button
              onClick={() => setCmdOpen(true)}
              style={{
                width: 280,
                height: 36,
                background: VANMINH_COLORS.bgContainer,
                borderColor: VANMINH_COLORS.borderStrong,
                color: VANMINH_COLORS.textMuted,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '0 12px',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 13.5 }}>
                <SearchOutlined /> Tra mã bưu cục, nhân sự, nhật ký...
              </span>
              <Tag style={{ margin: 0, fontSize: 11 }}>Ctrl K</Tag>
            </Button>
          </Space>

          <Space size={16}>
            <div style={{ textAlign: 'right', lineHeight: 1.25 }}>
              <div style={{ fontWeight: 700, fontSize: 13.5, color: VANMINH_COLORS.textPrimary, fontVariantNumeric: 'tabular-nums' }}>
                {new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
              </div>
              <Text type="secondary" style={{ fontSize: 11.5 }}>
                {new Date().toLocaleDateString('vi-VN')}
              </Text>
            </div>

            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                height: 36,
                padding: '0 12px',
                borderRadius: 9,
                border: `1px solid ${VANMINH_COLORS.borderStrong}`,
                background: VANMINH_COLORS.bgContainer,
                fontWeight: 600,
                fontSize: 13.5,
                color: VANMINH_COLORS.textPrimary,
              }}
            >
              <ApartmentOutlined style={{ color: VANMINH_COLORS.primary }} />
              <span>Toàn quốc</span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Avatar
                style={{
                  backgroundColor: VANMINH_COLORS.brandYellowSoft,
                  color: VANMINH_COLORS.textPrimary,
                  fontWeight: 700,
                }}
              >
                {(session?.user.username ?? 'A').slice(0, 2).toUpperCase()}
              </Avatar>
              <div style={{ lineHeight: 1.25 }}>
                <div style={{ fontWeight: 600, fontSize: 13.5, color: VANMINH_COLORS.textPrimary }}>
                  {session?.user.username ?? 'admin'}
                </div>
                <Text type="secondary" style={{ fontSize: 11.5 }}>
                  Quản trị viên hệ thống
                </Text>
              </div>
            </div>

            <Button
              data-testid="admin-logout"
              icon={<LogoutOutlined />}
              onClick={() => void onLogout()}
            >
              Đăng xuất
            </Button>
          </Space>
        </Header>

        <Content
          data-testid="admin-main"
          style={{
            padding: '20px 24px 36px',
            minHeight: 'calc(100vh - 60px)',
          }}
        >
          <Outlet />
        </Content>
      </Layout>
      <VmCommandPalette
        open={cmdOpen}
        onOpenChange={setCmdOpen}
        placeholder="Tìm nhanh trang quản trị, bưu cục, phân quyền... (Ctrl + K)"
        items={[
          { id: 'dash', label: 'Tổng quan hệ thống', group: 'Tổng quan', icon: <DashboardOutlined />, onSelect: () => navigate(routePaths.dashboard) },
          { id: 'hubs', label: 'Quản lý Bưu cục & 3 Miền', group: 'Danh mục', icon: <ApartmentOutlined />, onSelect: () => navigate(routePaths.masterdataHubs) },
          { id: 'map', label: 'Bản đồ Mạng lưới & Geofence', group: 'Danh mục', icon: <GlobalOutlined />, onSelect: () => navigate(routePaths.masterdataHubNetworkMap) },
          { id: 'zones', label: 'Quản lý Zone Vùng', group: 'Danh mục', icon: <EnvironmentOutlined />, onSelect: () => navigate(routePaths.masterdataZones) },
          { id: 'ndr', label: 'Lý do lỗi NDR', group: 'Danh mục', icon: <WarningOutlined />, onSelect: () => navigate(routePaths.masterdataNdrReasons) },
          { id: 'cfg', label: 'Cấu hình tham số', group: 'Danh mục', icon: <ControlOutlined />, onSelect: () => navigate(routePaths.masterdataConfigs) },
          { id: 'ops', label: 'Tài khoản Vận hành (Ops)', group: 'Tài khoản & Phân quyền', icon: <TeamOutlined />, onSelect: () => navigate(routePaths.opsUsers) },
          { id: 'shipper', label: 'Tài khoản Bưu tá (Shipper)', group: 'Tài khoản & Phân quyền', icon: <CarOutlined />, onSelect: () => navigate(routePaths.shipperUsers) },
          { id: 'audit', label: 'Nhật ký Audit Log', group: 'Tài khoản & Phân quyền', icon: <AuditOutlined />, onSelect: () => navigate(routePaths.auditLogs) },
        ] satisfies VmCommandItem[]}
      />
    </Layout>
  );
}

export function AppRouter(): React.JSX.Element {
  const initialRoute = useMemo(() => resolveInitialAdminRoute(), []);

  const routesContent = (
    <Routes>
      <Route path={routePaths.login} element={<LoginPage />} />
      <Route element={<AdminGuard />}>
        <Route path={routePaths.appRoot} element={<AdminLayout />}>
          <Route index element={<Navigate to={routePaths.dashboard} replace />} />
          <Route path={routePaths.dashboardLeaf} element={<AdminDashboardPage />} />
          <Route path={routePaths.opsUsersLeaf} element={<OpsUsersPage />} />
          <Route path={routePaths.shipperUsersLeaf} element={<ShipperUsersPage />} />
          <Route path={routePaths.merchantUsersLeaf} element={<MerchantUsersPage />} />
          <Route path={routePaths.customerUsersLeaf} element={<CustomerUsersPage />} />
          <Route path={routePaths.courierPermissionsLeaf} element={<CourierPermissionMatrixPage />} />
          <Route path={routePaths.opsPermissionsLeaf} element={<OpsPermissionMatrixPage />} />
          <Route path={routePaths.auditLogsLeaf} element={<AdminAuditLogPage />} />
          <Route path={routePaths.masterdataHubsLeaf} element={<HubManagementPage />} />
          <Route path={routePaths.masterdataHubNetworkMapLeaf} element={<AdminHubGeofenceMapPage />} />
          <Route path={routePaths.masterdataZonesLeaf} element={<ZoneManagementPage />} />
          <Route path={routePaths.masterdataNdrReasonsLeaf} element={<NdrReasonManagementPage />} />
          <Route path={routePaths.masterdataConfigsLeaf} element={<ConfigManagementPage />} />
          <Route path={routePaths.policiesLeaf} element={<PolicyManagementPage />} />
          <Route path={routePaths.aiModelsLeaf} element={<AiModelsMonitoringPage />} />
          <Route path="terms" element={<Navigate to={routePaths.policies} replace />} />
        </Route>
      </Route>
      <Route path="/admin/terms" element={<Navigate to={routePaths.policies} replace />} />
      <Route path="*" element={<Navigate to={routePaths.login} replace />} />
    </Routes>
  );

  if (isTestEnv) {
    return <BrowserRouter>{routesContent}</BrowserRouter>;
  }

  return (
    <MemoryRouter initialEntries={[initialRoute]}>
      <AdminRoutePersistenceSync />
      {routesContent}
    </MemoryRouter>
  );
}

