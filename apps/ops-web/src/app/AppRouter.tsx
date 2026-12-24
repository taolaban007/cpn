import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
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

const OPS_ACTIVE_ROUTE_KEY = 'nexus_ops_active_route';
const isTestEnv = Boolean(import.meta.env.TEST || import.meta.env.MODE === 'test');

function resolveInitialOpsRoute(): string {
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
    const saved = sessionStorage.getItem(OPS_ACTIVE_ROUTE_KEY);
    if (saved && (saved.startsWith('/app') || saved === routePaths.dashboard)) {
      return saved;
    }
    return routePaths.dashboard;
  } catch {
    return routePaths.dashboard;
  }
}

function OpsRoutePersistenceSync(): null {
  const location = useLocation();

  useEffect(() => {
    if (isTestEnv || typeof window === 'undefined') {
      return;
    }
    if (location.pathname.startsWith('/app')) {
      try {
        sessionStorage.setItem(OPS_ACTIVE_ROUTE_KEY, location.pathname + location.search);
      } catch {}
    }
    // Mask browser address bar so it never exposes /app/function-groups/ or stale ?tab=... query params
    if (window.location.pathname !== routePaths.login && (window.location.pathname !== '/' || window.location.search !== '')) {
      try {
        window.history.replaceState(null, '', '/');
      } catch {}
    }
  }, [location.pathname, location.search]);

  return null;
}

import { useLogoutMutation } from '../features/auth/auth.api';
import { getStoredAuthSession } from '../features/auth/auth.session';
import { GlobalChatBubble } from '../features/chat/GlobalChatBubble';
import { LoginPage } from '../pages/auth/LoginPage';
import { DashboardPage } from '../pages/dashboard/DashboardPage';
import { ComingSoonPlaceholder } from '../pages/shared/ComingSoonPlaceholder';
import { routePaths } from '../navigation/routes';
import { useAuthStore } from '../store/authStore';
import { useHubsQuery } from '../features/masterdata/masterdata.api';
import { appEnv } from '../utils/env';
import { formatHubFullAddress } from '../utils/locationScope';
import { formatRoleLabel } from '../utils/logisticsLabels';
import { OpsUserAccountMenu } from '../features/auth/components/OpsUserAccountMenu';
import { OpsNotificationsModal, useOpsTodayNotifications } from '../features/notifications/OpsNotificationsModal';
import { Layout } from 'antd';
import { VmCommandPalette } from '@vm/ui';
import { NexusBrandLogo } from './NexusBrandLogo';
import {
  Globe2,
  MessageSquare,
  Search,
  Printer,
  RotateCcw,
  TrendingUp,
  FileCheck,
  BarChart3,
  FileSearch,
  Activity,
  Headphones,
  Scale,
  AlertTriangle,
  AlertOctagon,
  Clock,
  Layers,
  CheckSquare,
  Navigation,
  Store,
  Receipt,
  Truck,
  Download,
  Package,
  Building2,
  MapPin,
  Bell,
  X,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  LogOut,
  Map,
  Building,
  PanelLeft,
  Plus,
} from 'lucide-react';

function safeDynamicImport<T>(importer: () => Promise<T>): Promise<T> {
  return importer().catch((error: unknown) => {
    const message = (error as Error)?.message || String(error);
    const isChunkLoadFailed =
      message.includes('Failed to fetch dynamically imported module') ||
      message.includes('Loading chunk') ||
      message.includes('Importing a module script failed') ||
      (error as { name?: string })?.name === 'ChunkLoadError';

    if (isChunkLoadFailed && typeof window !== 'undefined') {
      const storageKey = 'ops_chunk_reload_timestamp';
      const lastReload = sessionStorage.getItem(storageKey);
      const now = Date.now();

      // Only auto-reload if not reloaded within the last 15 seconds
      if (!lastReload || now - parseInt(lastReload, 10) > 15000) {
        sessionStorage.setItem(storageKey, String(now));
        console.warn('[ChunkRetry] New deployment detected or chunk failed to load. Reloading application...');
        window.location.reload();
        // Return a pending promise so React Suspense waits for page reload without throwing
        return new Promise<never>(() => {});
      }
    }

    throw error;
  });
}

function lazyRoutePage<T extends React.ComponentType<any>>(
  loader: () => Promise<Record<string, T>>,
  exportName: string,
): React.LazyExoticComponent<T> {
  return lazy(() =>
    safeDynamicImport(loader).then((module) => ({
      default: module[exportName],
    })),
  );
}

import { SCOPE_OPTIONS, resolveAllowedScopes, resolveOpsRegion, resolveOpsTier, useOpsScopeStore, type ScopeLevel } from '../store/opsScopeStore';
import { canAccessOpsFeature, resolveOpsActor } from '../features/permissions/opsPermissions';
import { useHubScope } from '../hooks/useHubScope';

function OpsTierIcon({ icon, size = 14 }: { icon: string; size?: number }) {
  if (icon === 'public') return <Globe2 size={size} />;
  if (icon === 'map') return <Map size={size} />;
  if (icon === 'location_city') return <Building size={size} />;
  return <Building2 size={size} />;
}

const MasterOpsCommandCenterPage = lazy(() =>
  safeDynamicImport(() => import('../pages/dashboard/MasterOpsCommandCenterPage')).then((module) => ({
    default: module.MasterOpsCommandCenterPage,
  })),
);
const HqNetworkGeofenceMapPage = lazy(() =>
  safeDynamicImport(() => import('../pages/dashboard/HqNetworkGeofenceMapPage')).then((module) => ({
    default: module.HqNetworkGeofenceMapPage,
  })),
);
const DownloadCenterPage = lazy(() =>
  safeDynamicImport(() => import('../pages/download/DownloadCenterPage')).then((module) => ({
    default: module.DownloadCenterPage,
  })),
);
const CourierTaskTransferPage = lazy(() =>
  safeDynamicImport(() => import('../pages/function-groups/operations-platform/transfer/CourierTaskTransferPage')).then((module) => ({
    default: module.CourierTaskTransferPage,
  })),
);
const AnalyticsDashboardPage = lazy(() =>
  safeDynamicImport(() => import('../pages/dashboard/analytics/AnalyticsDashboardPage')).then((module) => ({
    default: module.AnalyticsDashboardPage,
  })),
);
const DebtAndCashflowReportPage = lazy(() =>
  safeDynamicImport(() => import('../pages/function-groups/finance-settlement/DebtAndCashflowReportPage')).then((module) => ({
    default: module.DebtAndCashflowReportPage,
  })),
);
const BranchDeliveryDispatchPage = lazyRoutePage(
  () => import('../pages/function-groups/branch-business/delivery-dispatch/BranchDeliveryDispatchPage'),
  'BranchDeliveryDispatchPage',
);
const BranchBusinessOrderCreatePage = lazyRoutePage(
  () => import('../pages/function-groups/branch-business/order-create/BranchBusinessOrderCreatePage'),
  'BranchBusinessOrderCreatePage',
);
const BranchFinanceCodSettlementPage = lazyRoutePage(
  () => import('../pages/function-groups/branch-business/finance-cod/BranchFinanceCodSettlementPage'),
  'BranchFinanceCodSettlementPage',
);
const BranchFinanceReconcilePage = lazyRoutePage(
  () => import('../pages/function-groups/branch-business/finance-reconcile/BranchFinanceReconcilePage'),
  'BranchFinanceReconcilePage',
);
const BranchShiftClosingPage = lazyRoutePage(
  () => import('../pages/function-groups/branch-business/shift-closing/BranchShiftClosingPage'),
  'BranchShiftClosingPage',
);
const CapabilityPlatformGroupPage = lazyRoutePage(
  () => import('../pages/function-groups/capability-platform/CapabilityPlatformGroupPage'),
  'CapabilityPlatformGroupPage',
);
const CustomerOrderDispatchPage = lazyRoutePage(
  () => import('../pages/function-groups/operations-platform/pickup-dispatch/CustomerOrderDispatchPage'),
  'CustomerOrderDispatchPage',
);
const DatabaseGroupPage = lazyRoutePage(
  () => import('../pages/function-groups/database/DatabaseGroupPage'),
  'DatabaseGroupPage',
);
const OperationsMetricsGroupPage = lazyRoutePage(
  () => import('../pages/function-groups/operations-metrics/OperationsMetricsGroupPage'),
  'OperationsMetricsGroupPage',
);
const OpsMetricsInventoryMonitorPage = lazyRoutePage(
  () => import('../pages/function-groups/operations-metrics/deadline/OpsMetricsInventoryMonitorPage'),
  'OpsMetricsInventoryMonitorPage',
);
const OperationsMetricsDerivedRoutePage = lazyRoutePage(
  () => import('../pages/function-groups/operations-metrics/shared/OperationsMetricsDerivedRoutePage'),
  'OperationsMetricsDerivedRoutePage',
);
const OperationsReportPage = lazyRoutePage(
  () => import('../pages/function-groups/operations-metrics/report/OperationsReportPage'),
  'OperationsReportPage',
);
const OperationsPlatformGroupPage = lazyRoutePage(
  () => import('../pages/function-groups/operations-platform/OperationsPlatformGroupPage'),
  'OperationsPlatformGroupPage',
);
const MonitorDataDongBaoPage = lazyRoutePage(
  () => import('../pages/function-groups/operations-platform/data-monitoring/MonitorDataDongBaoPage'),
  'MonitorDataDongBaoPage',
);
const MonitorDataHangDenPage = lazyRoutePage(
  () => import('../pages/function-groups/operations-platform/data-monitoring/MonitorDataHangDenPage'),
  'MonitorDataHangDenPage',
);
const MonitorDataHangGuiPage = lazyRoutePage(
  () => import('../pages/function-groups/operations-platform/data-monitoring/MonitorDataHangGuiPage'),
  'MonitorDataHangGuiPage',
);
const MonitorDataHangPhatPage = lazyRoutePage(
  () => import('../pages/function-groups/operations-platform/data-monitoring/MonitorDataHangPhatPage'),
  'MonitorDataHangPhatPage',
);
const ReturnBlockManagementPage = lazyRoutePage(
  () => import('../pages/function-groups/operations-platform/return-block/ReturnBlockManagementPage'),
  'ReturnBlockManagementPage',
);
const ReturnBlockRegistrationPage = lazyRoutePage(
  () => import('../pages/function-groups/operations-platform/return-block/ReturnBlockRegistrationPage'),
  'ReturnBlockRegistrationPage',
);
const ThermalLabelManagementPage = lazyRoutePage(
  () => import('../pages/function-groups/operations-platform/thermal-label/ThermalLabelManagementPage'),
  'ThermalLabelManagementPage',
);
const ThermalLabelPrintPage = lazyRoutePage(
  () => import('../pages/function-groups/operations-platform/thermal-label/ThermalLabelPrintPage'),
  'ThermalLabelPrintPage',
);
const LinehaulTripManagementPage = lazyRoutePage(
  () => import('../pages/function-groups/operations-platform/linehaul/LinehaulTripManagementPage'),
  'LinehaulTripManagementPage',
);
const LinehaulVehicleSealPage = lazyRoutePage(
  () => import('../pages/function-groups/operations-platform/linehaul/LinehaulVehicleSealPage'),
  'LinehaulVehicleSealPage',
);
const LinehaulTripDataMonitorPage = lazyRoutePage(
  () => import('../pages/function-groups/operations-platform/linehaul/LinehaulTripDataMonitorPage'),
  'LinehaulTripDataMonitorPage',
);
const PlanningPlatformGroupPage = lazyRoutePage(
  () => import('../pages/function-groups/planning-platform/PlanningPlatformGroupPage'),
  'PlanningPlatformGroupPage',
);
const ServiceQualityGroupPage = lazyRoutePage(
  () => import('../pages/function-groups/service-quality/ServiceQualityGroupPage'),
  'ServiceQualityGroupPage',
);
const ServiceQualityIntegratedLookupPage = lazyRoutePage(
  () => import('../pages/function-groups/service-quality/lookup/ServiceQualityIntegratedLookupPage'),
  'ServiceQualityIntegratedLookupPage',
);
const ServiceQualityAbnormalManagementPage = lazyRoutePage(
  () => import('../pages/function-groups/service-quality/abnormal/ServiceQualityAbnormalManagementPage'),
  'ServiceQualityAbnormalManagementPage',
);
const ServiceQualityActionBoardPage = lazyRoutePage(
  () => import('../pages/function-groups/service-quality/proactive/ServiceQualityActionBoardPage'),
  'ServiceQualityActionBoardPage',
);
const StrayShipmentInvestigationPage = lazyRoutePage(
  () => import('../pages/function-groups/service-quality/investigation/StrayShipmentInvestigationPage'),
  'StrayShipmentInvestigationPage',
);
const ClaimsLiabilityManagementPage = lazyRoutePage(
  () => import('../pages/function-groups/service-quality/claims/ClaimsLiabilityManagementPage'),
  'ClaimsLiabilityManagementPage',
);
const CustomerServiceTicketsPage = lazyRoutePage(
  () => import('../pages/function-groups/service-quality/cskh/CustomerServiceTicketsPage'),
  'CustomerServiceTicketsPage',
);
const HubCompensationStatisticsPage = lazyRoutePage(
  () => import('../pages/function-groups/service-quality/claims/HubCompensationStatisticsPage'),
  'HubCompensationStatisticsPage',
);
const SmartDevicesGroupPage = lazyRoutePage(
  () => import('../pages/function-groups/smart-devices/SmartDevicesGroupPage'),
  'SmartDevicesGroupPage',
);

const NdrCaseDetailPage = lazyRoutePage(
  () => import('../pages/ndr/NdrCaseDetailPage'),
  'NdrCaseDetailPage',
);
const NdrHandlingPage = lazyRoutePage(
  () => import('../pages/ndr/NdrHandlingPage'),
  'NdrHandlingPage',
);
const HubScanPage = lazyRoutePage(
  () => import('../pages/scans/HubScanPage'),
  'HubScanPage',
);
const ShipmentDetailPage = lazyRoutePage(
  () => import('../pages/shipments/ShipmentDetailPage'),
  'ShipmentDetailPage',
);
const ShipmentListPage = lazyRoutePage(
  () => import('../pages/shipments/ShipmentListPage'),
  'ShipmentListPage',
);
const TaskDetailPage = lazyRoutePage(
  () => import('../pages/tasks/TaskDetailPage'),
  'TaskDetailPage',
);
const CourierAreaAssignmentPage = lazyRoutePage(
  () => import('../pages/tasks/CourierAreaAssignmentPage'),
  'CourierAreaAssignmentPage',
);
const OpsCourierChatPage = lazyRoutePage(
  () => import('../pages/chat/OpsCourierChatPage'),
  'OpsCourierChatPage',
);
const TrackingDetailPage = lazyRoutePage(
  () => import('../pages/tracking/TrackingDetailPage'),
  'TrackingDetailPage',
);
const TrackingLookupPage = lazyRoutePage(
  () => import('../pages/tracking/TrackingLookupPage'),
  'TrackingLookupPage',
);

function AuthGuard(): React.JSX.Element {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  const status = useAuthStore((state) => state.status);
  const location = useLocation();

  if (status === 'restoring' || (!isAuthenticated && getStoredAuthSession())) {
    return <RouteLoadingFallback />;
  }

  return isAuthenticated
    ? <Outlet />
    : <Navigate to={routePaths.login} replace state={{ from: location }} />;
}

function RouteLoadingFallback(): React.JSX.Element {
  return <div className="ops-route-loading">Đang tải...</div>;
}

function OpsModuleRoute({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}): React.JSX.Element {
  if (!appEnv.enableFullOpsModules) {
    return (
      <ComingSoonPlaceholder
        title={title}
        description="Module này là một phần của Ops Web production roadmap và đang tắt trong cấu hình core-only hiện tại."
        visionText="Đặt VITE_ENABLE_FULL_OPS_MODULES=true hoặc bỏ trống biến này để hiển thị đầy đủ các luồng nghiệp vụ."
        phaseLabel="Full module disabled"
        badgeLabel="Disabled"
      />
    );
  }

  return <>{children}</>;
}

type SidebarIconName =
  | 'hq_command'
  | 'tracking_lookup'
  | 'chat'
  | 'thermal_label'
  | 'return_block'
  | 'monitor_data'
  | 'proof_management'
  | 'operation_report'
  | 'service_lookup'
  | 'service_proactive'
  | 'service_care'
  | 'service_weight'
  | 'service_abnormal'
  | 'metrics_abnormal'
  | 'metrics_deadline'
  | 'metrics_planning'
  | 'metrics_action'
  | 'shipment_dispatch'
  | 'branch_order_management'
  | 'branch_finance_settlement'
  | 'linehaul_transport'
  | 'download';

type SidebarPanelKind =
  | 'return_block'
  | 'monitor_data'
  | 'shipment_dispatch'
  | 'branch_finance_settlement'
  | 'linehaul_transport';

interface TopNavItem {
  id: string;
  label: string;
  to: string;
  icon?: SidebarIconName;
  isActive: boolean;
}

interface SidebarItem {
  label: string;
  icon: SidebarIconName;
  to?: string;
  kind?: SidebarPanelKind;
  sectionLabel?: string;
}

function pathMatches(pathname: string, basePath: string): boolean {
  return pathname === basePath || pathname.startsWith(`${basePath}/`);
}

function isRouteOrTabActive(currentPath: string, currentSearch: string, targetTo: string): boolean {
  const [targetPath, targetQuery] = targetTo.split('?');
  if (!pathMatches(currentPath, targetPath)) {
    return false;
  }
  if (!targetQuery) {
    return true;
  }
  const currentParams = new URLSearchParams(currentSearch);
  const targetParams = new URLSearchParams(targetQuery);
  for (const [key, value] of targetParams.entries()) {
    if (currentParams.get(key) !== value) {
      return false;
    }
  }
  return true;
}

function SidebarIcon({
  name,
  size = 17,
  className,
}: {
  name: SidebarIconName;
  size?: number;
  className?: string;
}): React.JSX.Element {
  const props = { size, strokeWidth: 1.8, className, 'aria-hidden': true };

  switch (name) {
    case 'hq_command':
      return <Globe2 {...props} />;
    case 'chat':
      return <MessageSquare {...props} />;
    case 'tracking_lookup':
      return <Search {...props} />;
    case 'thermal_label':
      return <Printer {...props} />;
    case 'return_block':
      return <RotateCcw {...props} />;
    case 'monitor_data':
      return <TrendingUp {...props} />;
    case 'proof_management':
      return <FileCheck {...props} />;
    case 'operation_report':
      return <BarChart3 {...props} />;
    case 'service_lookup':
      return <FileSearch {...props} />;
    case 'service_proactive':
      return <Activity {...props} />;
    case 'service_care':
      return <Headphones {...props} />;
    case 'service_weight':
      return <Scale {...props} />;
    case 'service_abnormal':
      return <AlertTriangle {...props} />;
    case 'metrics_abnormal':
      return <AlertOctagon {...props} />;
    case 'metrics_deadline':
      return <Clock {...props} />;
    case 'metrics_planning':
      return <Layers {...props} />;
    case 'metrics_action':
      return <CheckSquare {...props} />;
    case 'shipment_dispatch':
      return <Navigation {...props} />;
    case 'branch_order_management':
      return <Store {...props} />;
    case 'branch_finance_settlement':
      return <Receipt {...props} />;
    case 'linehaul_transport':
      return <Truck {...props} />;
    case 'download':
      return <Download {...props} />;
    default:
      return <Package {...props} />;
  }
}


function DashboardLayout(): React.JSX.Element {
  const session = useAuthStore((state) => state.session);
  const accessToken = session?.tokens.accessToken ?? null;
  const navigate = useNavigate();
  const location = useLocation();
  const logoutMutation = useLogoutMutation(accessToken);
  const [quickSearchCode, setQuickSearchCode] = useState('');
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const notificationsBellRef = useRef<HTMLButtonElement | null>(null);

  const roleText =
    (session?.user.roles ?? []).map((role) => formatRoleLabel(role)).join(', ') ||
    'Nhân viên điều hành';
  const enableFullOpsModules = appEnv.enableFullOpsModules;
  const operatorName = session?.user.username ?? 'OPS User';
  const operatorInitial = operatorName.trim().charAt(0).toUpperCase() || 'O';

  const scopeLevel = useOpsScopeStore((state) => state.scopeLevel);
  const setScopeLevel = useOpsScopeStore((state) => state.setScopeLevel);

  const hubsQuery = useHubsQuery(accessToken, {});
  const primaryHubCode = (session?.user.hubCodes ?? [])[0] ?? '';
  const currentOperatorHub = useMemo(() => {
    const list = hubsQuery.data ?? [];
    if (!primaryHubCode) {
      return null;
    }
    const norm = primaryHubCode.trim().toUpperCase();
    return list.find((h) => h.code.trim().toUpperCase() === norm) ?? null;
  }, [hubsQuery.data, primaryHubCode]);

  const opsTierMeta = useMemo(() => {
    return resolveOpsTier(
      session?.user.username,
      session?.user.roles,
      session?.user.hubCodes,
      currentOperatorHub,
    );
  }, [session?.user.username, session?.user.roles, session?.user.hubCodes, currentOperatorHub]);

  const allowedScopes = useMemo(() => {
    return resolveAllowedScopes(
      session?.user.username,
      session?.user.roles,
      session?.user.hubCodes,
      currentOperatorHub,
    );
  }, [session?.user.username, session?.user.roles, session?.user.hubCodes, currentOperatorHub]);

  useEffect(() => {
    if (opsTierMeta.tier === 'HQ') {
      if (scopeLevel !== 'NATIONWIDE') setScopeLevel('NATIONWIDE');
    } else if (opsTierMeta.tier === 'REGION') {
      const region =
        resolveOpsRegion(session?.user.username, session?.user.hubCodes, currentOperatorHub) ?? 'SOUTH';
      const target =
        region === 'NORTH' ? 'REGION_NORTH' : region === 'CENTRAL' ? 'REGION_CENTRAL' : 'REGION_SOUTH';
      if (scopeLevel !== target) setScopeLevel(target);
    } else if (opsTierMeta.tier === 'PROVINCE') {
      if (scopeLevel !== 'PROVINCE') setScopeLevel('PROVINCE');
    } else if (opsTierMeta.tier === 'WARD') {
      if (scopeLevel !== 'HUB') setScopeLevel('HUB');
    }
  }, [opsTierMeta.tier, session?.user.username, session?.user.hubCodes, currentOperatorHub, setScopeLevel]);

  const currentOperatorHubAddress = useMemo(() => {
    return formatHubFullAddress(currentOperatorHub);
  }, [currentOperatorHub]);
  // Always show persistent AntD-style Left Sidebar across all ops-web routes including Dashboard
  const isDashboardRoute = false;

  const hubScope = useHubScope();
  const todayNotifs = useOpsTodayNotifications({
    accessToken,
    userKey: session?.user.id || session?.user.username || 'ops',
    scopedHubCodes:
      hubScope.isAllSystem
        ? undefined
        : hubScope.scopedHubCodes.length > 0
          ? hubScope.scopedHubCodes
          : session?.user.hubCodes,
    isOpen: isNotificationsOpen,
  });
  const canViewHq = canAccessOpsFeature(session?.user, 'nav.hq-command-center');
  const canViewBranch = canAccessOpsFeature(session?.user, 'nav.branch-business');
  const canViewFleet = canAccessOpsFeature(session?.user, 'nav.linehaul-fleet-control');

  interface ClusterMenuItem {
    label: string;
    icon: SidebarIconName;
    to: string;
    keywords: string;
  }

  interface MenuCluster {
    id: string;
    label: string;
    shortLabel: string;
    colorTheme: 'hq' | 'warehouse' | 'dispatch' | 'linehaul' | 'quality' | 'finance' | 'analytics' | 'planning';
    icon: SidebarIconName;
    to: string;
    visible?: boolean;
    items: ClusterMenuItem[];
  }

  const menuClusters: MenuCluster[] = useMemo(
    () => [
      ...(canViewHq
        ? [
            {
              id: 'hq',
              label: 'Chỉ huy & Mạng lưới HQ',
              shortLabel: 'Chỉ huy HQ',
              colorTheme: 'hq' as const,
              icon: 'hq_command' as const,
              to: routePaths.masterOpsCommandCenter,
              visible: canViewHq,
              items: [
                {
                  label: 'Trung tâm chỉ huy HQ',
                  icon: 'hq_command' as const,
                  to: routePaths.masterOpsCommandCenter,
                  keywords: 'chi huy hq command center vi mo bac trung nam',
                },
                {
                  label: 'Bản đồ Mạng lưới & Hub',
                  icon: 'tracking_lookup' as const,
                  to: routePaths.masterdataHubNetworkMap,
                  keywords: 'ban do mang luoi hub geofence phan vung',
                },
                {
                  label: 'Báo cáo Ban Giám đốc',
                  icon: 'operation_report' as const,
                  to: routePaths.analyticsDashboard,
                  keywords: 'bao cao ban giam doc tong quan buu cuc doanh thu cod ton kho su co',
                },
                {
                  label: 'Báo cáo Công nợ & COD 6 cấp',
                  icon: 'finance_cod' as const,
                  to: routePaths.comingSoonDebtReport,
                  keywords: 'bao cao cong no nop tien cod 6 cap han muc shipper',
                },
                {
                  label: 'Báo cáo Vận hành & KPI',
                  icon: 'operation_report' as const,
                  to: routePaths.opsMetricsReport,
                  keywords: 'bao cao van hanh kpi san luong',
                },
                {
                  label: 'Quy hoạch & Dự báo tải',
                  icon: 'metrics_planning' as const,
                  to: routePaths.groupPlanningPlatform,
                  keywords: 'quy hoach du bao tai san luong mua sale',
                },
              ],
            },
          ]
        : []),
      {
        id: 'branch_warehouse',
        label: 'Bưu cục',
        shortLabel: 'Bưu cục',
        colorTheme: 'warehouse' as const,
        icon: 'branch_order_management' as const,
        to: routePaths.groupBranchBusiness,
        items: [
          {
            label: 'Quản lý vận đơn',
            icon: 'branch_order_management' as const,
            to: routePaths.shipments,
            keywords: 'quan ly van don don hang danh sach tra cuu hang den hang gui hang phat',
          },
          {
            label: 'Tạo vận đơn',
            icon: 'branch_order_management' as const,
            to: routePaths.branchBusinessOrderCreate,
            keywords: 'tao van don tai quay khach le gui hang',
          },
          {
            label: 'Quét mã vận đơn',
            icon: 'tracking_lookup' as const,
            to: routePaths.scans,
            keywords: 'quet ma vach hub inbound outbound scan lay hang nhan hang',
          },
          {
            label: 'Kiểm kê kho',
            icon: 'metrics_deadline' as const,
            to: routePaths.opsMetricsDeadlineInventory,
            keywords: 'kiem ke ton kho buu cuc don ton luu kho',
          },
          {
            label: 'Chốt ca',
            icon: 'metrics_action' as const,
            to: routePaths.branchBusinessShiftClosing,
            keywords: 'chot ca cuoi ngay ban giao ca sang chieu',
          },
          {
            label: 'Quyết toán COD',
            icon: 'branch_finance_settlement' as const,
            to: `${routePaths.branchBusinessFinanceCod}?tab=cod`,
            keywords: 'quyet toan thu ho cod nop quy buu ta shipper tai chinh dong tien',
          },
          {
            label: 'Đối soát công nợ',
            icon: 'branch_finance_settlement' as const,
            to: `${routePaths.branchBusinessFinanceCod}?tab=reconcile`,
            keywords: 'doi soat cong no buu cuc khoa so cong no',
          },
        ],
      },
      {
        id: 'branch_dispatch',
        label: 'Điều phối',
        shortLabel: 'Điều phối',
        colorTheme: 'dispatch' as const,
        icon: 'shipment_dispatch' as const,
        to: routePaths.groupOperationsPlatform,
        items: [
          {
            label: 'Điều phối phát hàng',
            icon: 'shipment_dispatch' as const,
            to: routePaths.operationsPlatformDeliveryDispatch,
            keywords: 'dieu phoi phat hang giao hang shipper',
          },
          {
            label: 'Điều phối lấy hàng',
            icon: 'shipment_dispatch' as const,
            to: routePaths.operationsPlatformPickupDispatch,
            keywords: 'dieu phoi lay hang gom don shop',
          },
          {
            label: 'Phân vùng Tuyến Shipper',
            icon: 'tracking_lookup' as const,
            to: routePaths.courierAreaAssignment,
            keywords: 'phan vung shipper tuyen buu ta khu vuc dai toa do',
          },
          {
            label: 'Chat với Bưu tá',
            icon: 'chat' as const,
            to: routePaths.operationsPlatformChat,
            keywords: 'chat voi buu ta trao doi noi bo',
          },
        ],
      },
      {
        id: 'linehaul',
        label: 'Trung chuyển',
        shortLabel: 'Trung chuyển',
        colorTheme: 'linehaul' as const,
        icon: 'linehaul_transport' as const,
        to: routePaths.groupCapabilityPlatform,
        items: [
          {
            label: 'Chuyến xe tải đường trục',
            icon: 'linehaul_transport' as const,
            to: `${routePaths.linehaulTripManagement}?tab=trips`,
            keywords: 'quan ly chuyen xe tai linehaul xuat ben lap chuyen xe gan tai xe',
          },
          {
            label: 'Niêm phong & Kẹp chì Seal',
            icon: 'proof_management' as const,
            to: `${routePaths.linehaulTripManagement}?tab=seal`,
            keywords: 'niem phong kep chi seal xuat ben cat chi tiep nhan',
          },
          {
            label: 'Giám sát Dữ liệu xe tải',
            icon: 'monitor_data' as const,
            to: `${routePaths.linehaulTripManagement}?tab=monitor`,
            keywords: 'giam sat du lieu xe tai gps radar xe',
          },
          {
            label: 'Quản lý & In tem bao tải',
            icon: 'thermal_label' as const,
            to: routePaths.linehaulBagLabelManagement,
            keywords: 'quan ly in tem bao tai dong bao bagging thermal print',
          },
        ],
      },
      {
        id: 'quality',
        label: 'Sự cố & khiếu nại',
        shortLabel: 'Khiếu nại',
        colorTheme: 'quality' as const,
        icon: 'service_proactive' as const,
        to: routePaths.groupServiceQuality,
        items: [
          {
            label: 'Tra cứu tích hợp',
            icon: 'tracking_lookup' as const,
            to: routePaths.serviceQualityIntegratedLookup,
            keywords: 'tra cuu tich hop chi tiet don hang van don sdt che mat hinh anh pod',
          },
          {
            label: 'Trung tâm CSKH & Khiếu nại',
            icon: 'service_care' as const,
            to: routePaths.customerServiceTickets,
            keywords: 'cskh khieu nai giuc giao doi dia chi ho tro khach hang ai handover sla 24h 48h',
          },
          {
            label: 'Giám định đơn lạc & CCTV',
            icon: 'metrics_action' as const,
            to: routePaths.strayShipmentInvestigation,
            keywords: 'giam dinh don lac phan tich log vet thao tac mat kien cctv giai trinh',
          },
          {
            label: 'Hồ sơ Bồi thường & Phân định',
            icon: 'service_weight' as const,
            to: `${routePaths.claimsLiabilityManagement}?tab=liability`,
            keywords: 'ho so den bu phan dinh trach nhiem boi thuong che tai',
          },
          {
            label: 'Thống kê Bồi thường Hub',
            icon: 'operation_report' as const,
            to: `${routePaths.claimsLiabilityManagement}?tab=statistics`,
            keywords: 'thong ke ty le that thoat kpi boi thuong',
          },
          {
            label: 'Xử lý Giao thất bại (NDR)',
            icon: 'service_abnormal' as const,
            to: `${routePaths.ndr}?tab=ndr`,
            keywords: 'xu ly giao that bai ndr hen lai sai dia chi',
          },
          {
            label: 'Quản lý Hàng chuyển hoàn',
            icon: 'return_block' as const,
            to: `${routePaths.ndr}?tab=return-block`,
            keywords: 'chuyen hoan tra hang ve shop tao don hoan nhap kho hoan',
          },
          {
            label: 'Giám sát Rủi ro & Radar SLA',
            icon: 'service_proactive' as const,
            to: routePaths.serviceQualityAbnormalManagement,
            keywords: 'hang bat thuong hu hong be vo bien ban radar canh bao sla',
          },
        ],
      },
      {
        id: 'operations_metrics',
        label: 'Báo cáo',
        shortLabel: 'Báo cáo',
        colorTheme: 'analytics' as const,
        icon: 'operation_report' as const,
        to: routePaths.groupOperationsMetrics,
        items: [
          {
            label: 'Báo cáo Ban Giám đốc',
            icon: 'operation_report' as const,
            to: routePaths.analyticsDashboard,
            keywords: 'bao cao ban giam doc tong quan buu cuc doanh thu cod ton kho su co',
          },
          {
            label: 'Báo cáo Công nợ & COD 6 cấp',
            icon: 'finance_cod' as const,
            to: routePaths.comingSoonDebtReport,
            keywords: 'bao cao cong no nop tien cod 6 cap han muc shipper',
          },
          {
            label: 'Báo cáo Vận hành & KPI',
            icon: 'operation_report' as const,
            to: routePaths.opsMetricsReport,
            keywords: 'bao cao van hanh kpi san luong',
          },
          {
            label: 'Bảng điều phối thao tác',
            icon: 'metrics_action' as const,
            to: routePaths.opsMetricsActionExecutionBoard,
            keywords: 'ban dieu phoi thao tac xu ly nhanh',
          },
          {
            label: 'Giám sát tồn kho bưu cục',
            icon: 'metrics_deadline' as const,
            to: routePaths.opsMetricsDeadlineInventory,
            keywords: 'kiem ke ton kho buu cuc don ton luu kho',
          },
        ],
      },
      {
        id: 'planning_platform',
        label: 'Quy hoạch & dự báo',
        shortLabel: 'Quy hoạch',
        colorTheme: 'planning' as const,
        icon: 'metrics_planning' as const,
        to: routePaths.groupPlanningPlatform,
        items: [
          {
            label: 'Quy hoạch tải trọng & mạng lưới',
            icon: 'metrics_planning' as const,
            to: routePaths.groupPlanningPlatform,
            keywords: 'quy hoach du bao tai san luong mua sale can bang cong suat',
          },
          {
            label: 'Bản đồ Mạng lưới & Hub',
            icon: 'tracking_lookup' as const,
            to: routePaths.masterdataHubNetworkMap,
            keywords: 'ban do mang luoi hub geofence phan vung ban kinh',
          },
        ],
      },
    ],
    [canViewHq],
  );

  const quickTools = useMemo(
    () => [
      {
        label: 'Tin nhắn',
        title: 'Tin nhắn / Chat với Bưu tá',
        icon: 'chat' as SidebarIconName,
        to: routePaths.operationsPlatformChat,
      },
      {
        label: 'Tra cứu',
        title: 'Tra cứu hành trình vận đơn',
        icon: 'tracking_lookup' as SidebarIconName,
        to: routePaths.tracking,
      },
      {
        label: 'In nhãn',
        title: 'In tem nhãn vận đơn',
        icon: 'thermal_label' as SidebarIconName,
        to: routePaths.thermalLabelPrint,
      },
      {
        label: 'Tải về',
        title: 'Trung tâm tải về',
        icon: 'download' as SidebarIconName,
        to: routePaths.downloadCenter,
      },
    ],
    [],
  );

  const activeClusterId = useMemo(() => {
    for (const cluster of menuClusters) {
      if (
        cluster.visible !== false &&
        cluster.items.some((item) => isRouteOrTabActive(location.pathname, location.search, item.to))
      ) {
        return cluster.id;
      }
    }
    if (
      pathMatches(location.pathname, routePaths.masterOpsCommandCenter) ||
      pathMatches(location.pathname, routePaths.groupHqOperations) ||
      location.pathname.startsWith('/app/hq-')
    ) {
      return 'hq';
    }
    if (
      pathMatches(location.pathname, routePaths.operationsPlatformPickupDispatch) ||
      pathMatches(location.pathname, routePaths.operationsPlatformDeliveryDispatch) ||
      pathMatches(location.pathname, routePaths.courierAreaAssignment) ||
      pathMatches(location.pathname, routePaths.courierTaskTransfer) ||
      pathMatches(location.pathname, routePaths.groupOperationsPlatform) ||
      location.pathname.startsWith('/app/function-groups/operations-platform')
    ) {
      return 'branch_dispatch';
    }
    if (
      pathMatches(location.pathname, routePaths.shipments) ||
      pathMatches(location.pathname, routePaths.scans) ||
      pathMatches(location.pathname, routePaths.groupBranchBusiness) ||
      location.pathname.startsWith('/app/function-groups/branch-business')
    ) {
      return 'branch_warehouse';
    }
    if (
      pathMatches(location.pathname, routePaths.linehaulRoot) ||
      pathMatches(location.pathname, routePaths.groupCapabilityPlatform)
    ) {
      return 'linehaul';
    }
    if (
      pathMatches(location.pathname, routePaths.groupServiceQuality) ||
      pathMatches(location.pathname, routePaths.ndr) ||
      pathMatches(location.pathname, routePaths.returnBlockRoot)
    ) {
      return 'quality';
    }
    if (
      pathMatches(location.pathname, routePaths.groupOperationsMetrics) ||
      location.pathname.startsWith('/app/function-groups/operations-metrics')
    ) {
      return 'operations_metrics';
    }
    if (
      pathMatches(location.pathname, routePaths.groupPlanningPlatform) ||
      location.pathname.startsWith('/app/function-groups/planning-platform')
    ) {
      return 'planning_platform';
    }
    if (
      pathMatches(location.pathname, routePaths.groupFinanceSettlement) ||
      pathMatches(location.pathname, routePaths.branchBusinessFinanceSettlementRoot)
    ) {
      return 'branch_warehouse';
    }
    return null;
  }, [location.pathname, location.search, menuClusters]);

  const [openClusters, setOpenClusters] = useState<Record<string, boolean>>({
    hq: true,
    branch_warehouse: true,
    branch_dispatch: true,
    linehaul: true,
    quality: true,
    operations_metrics: true,
    planning_platform: true,
  });

  useEffect(() => {
    if (activeClusterId) {
      setOpenClusters((prev) =>
        prev[activeClusterId] ? prev : { ...prev, [activeClusterId]: true },
      );
    }
  }, [activeClusterId]);

  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ops_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });

  const toggleSidebar = () => {
    setIsSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('ops_sidebar_collapsed', String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        const target = e.target as HTMLElement | null;
        if (
          target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.isContentEditable)
        ) {
          return;
        }
        e.preventDefault();
        toggleSidebar();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const [clockNow, setClockNow] = useState<Date>(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setClockNow(new Date()), 30000);
    return () => window.clearInterval(timer);
  }, []);
  const headerTimeStr = clockNow.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', hour12: false });
  const headerDateStr = clockNow.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });

  const [menuSearchKeyword, setMenuSearchKeyword] = useState('');
  const normalizedSearch = menuSearchKeyword.trim().toLowerCase();
  const isSearching = Boolean(normalizedSearch);

  const filteredClusters = useMemo(() => {
    return menuClusters
      .filter((cluster) => cluster.visible !== false)
      .map((cluster) => {
        if (!isSearching) {
          return cluster;
        }
        const matched = cluster.items.filter(
          (item) =>
            item.label.toLowerCase().includes(normalizedSearch) ||
            item.keywords.toLowerCase().includes(normalizedSearch),
        );
        return { ...cluster, items: matched };
      })
      .filter((cluster) => !isSearching || cluster.items.length > 0);
  }, [isSearching, menuClusters, normalizedSearch]);

  const topNavItems: TopNavItem[] = enableFullOpsModules
    ? [
        ...menuClusters
          .filter((c) => c.visible !== false)
          .map((c) => ({
            id: c.id,
            label: c.shortLabel,
            to: c.to,
            icon: c.icon,
            isActive: activeClusterId === c.id,
          })),
        {
          id: 'download',
          label: 'Tải về',
          to: routePaths.downloadCenter,
          icon: 'download' as const,
          isActive: pathMatches(location.pathname, routePaths.downloadCenter),
        },
      ]
    : [
        {
          id: 'shipments',
          label: 'Vận đơn',
          to: routePaths.shipments,
          icon: 'branch_order_management' as const,
          isActive: pathMatches(location.pathname, routePaths.shipments),
        },
        {
          id: 'analytics',
          label: 'Báo cáo',
          to: routePaths.analyticsDashboard,
          icon: 'operation_report' as const,
          isActive: pathMatches(location.pathname, routePaths.analyticsDashboard),
        },
      ];

  const activeTabLabel = useMemo(() => {
    for (const cluster of menuClusters) {
      for (const item of cluster.items) {
        if (isRouteOrTabActive(location.pathname, location.search, item.to)) {
          return item.label;
        }
      }
    }
    for (const tool of quickTools) {
      if (pathMatches(location.pathname, tool.to)) {
        return tool.title;
      }
    }
    if (pathMatches(location.pathname, routePaths.tracking)) {
      return 'Tra cứu hành trình';
    }
    return 'Trang chủ';
  }, [location.pathname, location.search, menuClusters, quickTools]);

  const onQuickSearch = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const normalized = quickSearchCode.trim().toUpperCase();
    if (!normalized) {
      return;
    }

    setQuickSearchCode('');
    navigate(routePaths.trackingDetail(normalized));
  };

  const onLogout = async () => {
    try {
      sessionStorage.removeItem(OPS_ACTIVE_ROUTE_KEY);
    } catch {}
    await logoutMutation.mutateAsync();
    navigate(routePaths.login, { replace: true });
  };

  if (isDashboardRoute) {
    return (
      <>
        <div className="ops-layout ops-layout--no-sidebar">
          <div className="ops-workspace ops-workspace--full">
            <header className="ops-topbar ops-topbar--full">
              <button
                type="button"
                className="ops-topbar-brand ops-topbar-brand--button"
                onClick={() => navigate(routePaths.dashboard)}
                aria-label="Go to dashboard"
                style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}
              >
                <NexusBrandLogo size={32} portal="ops" showLabel={true} />
              </button>

              <div className="ops-topbar-actions">
                <form onSubmit={onQuickSearch} className="ops-header-search" role="search">
                  <Search size={16} strokeWidth={2} className="ops-header-search-icon" aria-hidden="true" />
                  <input
                    type="text"
                    value={quickSearchCode}
                    onChange={(event) => setQuickSearchCode(event.target.value)}
                    placeholder="Tra cứu vận đơn..."
                    aria-label="Tra cứu mã vận đơn"
                    className="ops-header-search-input"
                  />
                  <kbd className="ops-header-search-shortcut" title="Nhấn Enter để tra cứu">↵ Enter</kbd>
                </form>

                <div className="ops-header-divider" />

                <div className="ops-header-scope-group">
                  <span
                    className="ops-scope-badge"
                    style={{
                      backgroundColor: `${opsTierMeta.badgeColor}15`,
                      color: opsTierMeta.badgeColor,
                      borderColor: `${opsTierMeta.badgeColor}35`,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px',
                      padding: '5px 12px',
                      borderRadius: '8px',
                      fontWeight: 700,
                      fontSize: '12px',
                    }}
                    title={`${opsTierMeta.label}\n${opsTierMeta.description}\n(Quyền kế thừa tự động theo cấp bậc)`}
                  >
                    <OpsTierIcon icon={opsTierMeta.icon} size={15} />
                    <span>{opsTierMeta.badgeLabel}</span>
                  </span>
                </div>

                <button
                  ref={notificationsBellRef}
                  type="button"
                  className="ops-header-icon-btn"
                  aria-label={`Thông báo mới trong ngày (${todayNotifs.totalCount})`}
                  aria-expanded={isNotificationsOpen}
                  aria-haspopup="dialog"
                  title="Thông báo mới trong ngày"
                  onClick={() => setIsNotificationsOpen((prev) => !prev)}
                >
                  <Bell size={18} strokeWidth={2} aria-hidden="true" />
                  {todayNotifs.totalCount > 0 && (
                    <span className="ops-bell-count-badge">
                      {todayNotifs.totalCount > 99 ? '99+' : todayNotifs.totalCount}
                    </span>
                  )}
                </button>

                <div className="ops-header-divider" />

                <div className="ops-header-user-group" aria-label="Tài khoản">
                  <div className="ops-header-user-card" title={`${operatorName} (${roleText})`}>
                    <div className="ops-header-avatar">
                      {operatorInitial}
                      <span className="ops-header-online-dot" />
                    </div>
                    <div className="ops-header-user-info">
                      <span className="ops-header-username">{operatorName}</span>
                      <span className="ops-header-userrole">{roleText.split(',')[0]}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="ops-header-logout-btn"
                    disabled={logoutMutation.isPending}
                    onClick={() => void onLogout()}
                    aria-label="Đăng xuất"
                    title={logoutMutation.isPending ? 'Đang đăng xuất...' : 'Đăng xuất tài khoản'}
                  >
                    <LogOut size={16} />
                  </button>
                </div>
              </div>
            </header>

            <main className="ops-main-panel ops-main-panel--flat">
              <Outlet />
            </main>
          </div>
        </div>
        <GlobalChatBubble />
        <OpsNotificationsModal
          isOpen={isNotificationsOpen}
          onClose={() => setIsNotificationsOpen(false)}
          notifications={todayNotifs.notifications}
          isLoading={todayNotifs.isLoading}
          todayDateLabel={todayNotifs.todayDateLabel}
          currentOperatorHub={currentOperatorHub}
          anchorRef={notificationsBellRef}
          onDismissOne={todayNotifs.dismissOne}
          onDismissAll={todayNotifs.dismissAll}
          onSelectNotification={(item) => {
            setIsNotificationsOpen(false);
            if (item.targetPath) navigate(item.targetPath);
          }}
        />
      </>
    );
  }

  const opsClusters = filteredClusters.filter((c) => !['planning', 'masterdata', 'system'].includes(c.id));
  const mgmtClusters = filteredClusters.filter((c) => ['planning', 'masterdata', 'system'].includes(c.id));

  const renderSmartpostCluster = (cluster: (typeof filteredClusters)[number]) => {
    const isOpen = isSearching || Boolean(openClusters[cluster.id]);
    const isClusterCurrent = activeClusterId === cluster.id;

    return (
      <div key={cluster.id} style={{ marginBottom: 4 }}>
        <button
          type="button"
          onClick={() => {
            if (!isSearching) {
              setOpenClusters((prev) => ({
                ...prev,
                [cluster.id]: !prev[cluster.id],
              }));
            }
          }}
          aria-expanded={isOpen}
          style={{
            width: '100%',
            height: 40,
            padding: '0 12px',
            borderRadius: 10,
            border: 'none',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            background: isClusterCurrent ? '#00674B' : 'transparent',
            color: isClusterCurrent ? '#FFFFFF' : '#182F32',
            fontWeight: isClusterCurrent ? 600 : 500,
            fontSize: 13.5,
            transition: 'background 0.15s ease, color 0.15s ease',
            textAlign: 'left',
          }}
          onMouseEnter={(e) => {
            if (!isClusterCurrent) e.currentTarget.style.background = '#F4F7F6';
          }}
          onMouseLeave={(e) => {
            if (!isClusterCurrent) e.currentTarget.style.background = 'transparent';
          }}
        >
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: isClusterCurrent ? '#FFFFFF' : '#3D5553',
              flexShrink: 0,
            }}
          >
            <SidebarIcon name={cluster.icon} />
          </span>
          <span
            style={{
              flex: 1,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
          >
            {cluster.label}
          </span>
          <span
            style={{
              display: 'inline-flex',
              color: isClusterCurrent ? 'rgba(255,255,255,0.85)' : '#5B716C',
              transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
              transition: 'transform 0.18s ease',
              flexShrink: 0,
            }}
            aria-hidden="true"
          >
            <ChevronDown size={15} strokeWidth={2} />
          </span>
        </button>

        {isOpen ? (
          <div
            style={{
              marginLeft: 18,
              paddingLeft: 10,
              marginTop: 4,
              marginBottom: 8,
              borderLeft: '1.5px solid #E4EAE7',
              display: 'flex',
              flexDirection: 'column',
              gap: 2,
            }}
          >
            {cluster.items.map((item) => {
              const isItemActive = isRouteOrTabActive(
                location.pathname,
                location.search,
                item.to,
              );

              return (
                <button
                  key={item.to + item.label}
                  type="button"
                  onClick={() => navigate(item.to)}
                  style={{
                    position: 'relative',
                    width: '100%',
                    minHeight: 34,
                    padding: '6px 12px',
                    borderRadius: 8,
                    border: 'none',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    background: isItemActive ? '#E7F4EE' : 'transparent',
                    color: isItemActive ? '#00674B' : '#3D5553',
                    fontWeight: isItemActive ? 600 : 400,
                    fontSize: 13,
                    textAlign: 'left',
                    transition: 'background 0.14s ease, color 0.14s ease',
                  }}
                  onMouseEnter={(e) => {
                    if (!isItemActive) e.currentTarget.style.background = '#F4F7F6';
                  }}
                  onMouseLeave={(e) => {
                    if (!isItemActive) e.currentTarget.style.background = 'transparent';
                  }}
                >
                  {isItemActive && (
                    <span
                      style={{
                        position: 'absolute',
                        left: -14,
                        top: '50%',
                        transform: 'translateY(-50%)',
                        width: 6,
                        height: 6,
                        borderRadius: '50%',
                        background: '#00674B',
                      }}
                    />
                  )}
                  <span
                    style={{
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {item.label}
                  </span>
                </button>
              );
            })}
          </div>
        ) : null}
      </div>
    );
  };

  return (
    <>
      <Layout style={{ minHeight: '100vh', background: '#F4F7F6' }}>
        {/* Full-Height Left Sidebar — 100% Smartpost Văn Minh (cpn-overview.vercel.app) */}
        <Layout.Sider
          width={248}
          collapsedWidth={72}
          collapsible
          collapsed={isSidebarCollapsed}
          trigger={null}
          theme="light"
          style={{
            background: '#FFFFFF',
            borderRight: '1px solid #E4EAE7',
            position: 'sticky',
            top: 0,
            height: '100vh',
            overflow: 'hidden',
            zIndex: 30,
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
            {/* Brand Logo Header */}
            <button
              type="button"
              onClick={() => navigate(routePaths.dashboard)}
              aria-label="Về trang Tổng quan Văn Minh"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: isSidebarCollapsed ? '14px 0' : '14px 16px 10px',
                justifyContent: isSidebarCollapsed ? 'center' : 'flex-start',
                background: 'transparent',
                border: 'none',
                cursor: 'pointer',
                width: '100%',
                textAlign: 'left',
              }}
            >
              <div
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 8,
                  background: '#FFDB4D',
                  border: '1px solid #F5CB25',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  lineHeight: 1,
                }}
              >
                <span style={{ fontSize: 13, fontWeight: 900, color: '#00674B', letterSpacing: -0.5 }}>VM</span>
                <span style={{ fontSize: 6.5, fontWeight: 800, color: '#004E3C', marginTop: 1 }}>VĂN MINH</span>
              </div>
              {!isSidebarCollapsed && (
                <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                  <span style={{ fontSize: 16, fontWeight: 800, color: '#00674B', lineHeight: 1.15, letterSpacing: '-0.01em' }}>
                    Văn Minh
                  </span>
                  <span style={{ fontSize: 11.5, color: '#5B716C', fontWeight: 500, lineHeight: 1.25 }}>
                    Chuyển phát nhanh
                  </span>
                </div>
              )}
            </button>

            {/* Primary Warm Yellow CTA: + Tạo đơn hàng */}
            <div style={{ padding: isSidebarCollapsed ? '4px 14px 10px' : '4px 12px 10px' }}>
              <button
                type="button"
                className="vm-cta-yellow"
                onClick={() => navigate(routePaths.branchBusinessOrderCreate)}
                title="Tạo đơn hàng mới"
                style={{
                  width: '100%',
                  height: 40,
                  borderRadius: 10,
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: 13.5,
                  fontWeight: 700,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 6,
                }}
              >
                <Plus size={16} strokeWidth={2.5} />
                {!isSidebarCollapsed && <span>Tạo đơn hàng</span>}
              </button>
            </div>

            {/* Sidebar Search: Tìm chức năng / */}
            {isSidebarCollapsed ? (
              <div style={{ padding: '0 14px 10px', display: 'flex', justifyContent: 'center' }}>
                <button
                  type="button"
                  onClick={() => setIsSidebarCollapsed(false)}
                  title="Tìm chức năng"
                  style={{
                    width: 40,
                    height: 36,
                    borderRadius: 9,
                    border: '1px solid #E4EAE7',
                    background: '#F4F7F6',
                    color: '#5B716C',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                  }}
                >
                  <Search size={15} />
                </button>
              </div>
            ) : (
              <div style={{ padding: '0 12px 10px' }}>
                <label
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                    height: 36,
                    padding: '0 10px',
                    borderRadius: 9,
                    background: '#F4F7F6',
                    border: '1px solid #E4EAE7',
                    color: '#5B716C',
                  }}
                >
                  <Search size={14} strokeWidth={2} aria-hidden="true" style={{ flexShrink: 0 }} />
                  <input
                    type="text"
                    value={menuSearchKeyword}
                    onChange={(e) => setMenuSearchKeyword(e.target.value)}
                    placeholder="Tìm chức năng"
                    aria-label="Tìm chức năng"
                    style={{
                      flex: 1,
                      minWidth: 0,
                      border: 'none',
                      outline: 'none',
                      background: 'transparent',
                      fontSize: 13,
                      color: '#182F32',
                    }}
                  />
                  {menuSearchKeyword ? (
                    <button
                      type="button"
                      onClick={() => setMenuSearchKeyword('')}
                      aria-label="Xoá tìm kiếm"
                      style={{
                        border: 'none',
                        background: 'transparent',
                        color: '#5B716C',
                        cursor: 'pointer',
                        display: 'inline-flex',
                        padding: 0,
                      }}
                    >
                      <X size={13} />
                    </button>
                  ) : (
                    <kbd
                      style={{
                        fontSize: 11,
                        fontWeight: 600,
                        color: '#5B716C',
                        background: '#FFFFFF',
                        border: '1px solid #E4EAE7',
                        borderRadius: 5,
                        padding: '1px 6px',
                        lineHeight: 1.4,
                      }}
                    >
                      /
                    </kbd>
                  )}
                </label>
              </div>
            )}

            {/* Scrollable Navigation Tree */}
            <nav
              aria-label="Điều hướng chính"
              style={{
                flex: 1,
                overflowY: 'auto',
                padding: isSidebarCollapsed ? '4px 12px 16px' : '2px 10px 16px',
              }}
            >
              {isSidebarCollapsed ? (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                  {filteredClusters.map((cluster) => {
                    const isClusterCurrent = activeClusterId === cluster.id;
                    return (
                      <button
                        key={cluster.id}
                        type="button"
                        onClick={() => navigate(cluster.items[0]?.to || cluster.to)}
                        title={cluster.label}
                        aria-label={cluster.label}
                        style={{
                          width: 44,
                          height: 40,
                          borderRadius: 10,
                          border: 'none',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          background: isClusterCurrent ? '#00674B' : 'transparent',
                          color: isClusterCurrent ? '#FFFFFF' : '#3D5553',
                        }}
                      >
                        <SidebarIcon name={cluster.icon} />
                      </button>
                    );
                  })}
                </div>
              ) : filteredClusters.length === 0 ? (
                <div style={{ padding: '16px 12px', fontSize: 12.5, color: '#5B716C', textAlign: 'center' }}>
                  Không tìm thấy chức năng "{menuSearchKeyword}"
                </div>
              ) : (
                <>
                  {opsClusters.length > 0 && (
                    <div style={{ marginBottom: 12 }}>
                      <div
                        style={{
                          fontSize: 11.5,
                          fontWeight: 600,
                          color: '#5B716C',
                          padding: '6px 12px 6px',
                        }}
                      >
                        Vận hành
                      </div>
                      {opsClusters.map(renderSmartpostCluster)}
                    </div>
                  )}

                  {mgmtClusters.length > 0 && (
                    <div>
                      <div
                        style={{
                          fontSize: 11.5,
                          fontWeight: 600,
                          color: '#5B716C',
                          padding: '6px 12px 6px',
                        }}
                      >
                        Quản lý
                      </div>
                      {mgmtClusters.map(renderSmartpostCluster)}
                    </div>
                  )}
                </>
              )}
            </nav>
          </div>
        </Layout.Sider>

        {/* Right Workspace Column */}
        <Layout style={{ background: '#F4F7F6', minWidth: 0 }}>
          {/* Top Header Bar (58px, sits ONLY above right workspace) */}
          <Layout.Header
            style={{
              height: 58,
              lineHeight: '58px',
              background: '#FFFFFF',
              borderBottom: '1px solid #E4EAE7',
              padding: '0 22px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 16,
              position: 'sticky',
              top: 0,
              zIndex: 20,
            }}
          >
            {/* Left: Sidebar Toggle + Global Tracking Search */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, flex: 1 }}>
              <button
                type="button"
                onClick={toggleSidebar}
                title={isSidebarCollapsed ? 'Mở rộng menu (Ctrl+B)' : 'Thu gọn menu (Ctrl+B)'}
                aria-label="Bật tắt thanh điều hướng"
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 8,
                  border: 'none',
                  background: 'transparent',
                  color: '#5B716C',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  flexShrink: 0,
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.background = '#F4F7F6';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.background = 'transparent';
                }}
              >
                <PanelLeft size={18} strokeWidth={1.8} />
              </button>

              <form
                onSubmit={onQuickSearch}
                role="search"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  width: '100%',
                  maxWidth: 340,
                  height: 36,
                  padding: '0 12px',
                  borderRadius: 10,
                  border: '1px solid #E4EAE7',
                  background: '#FFFFFF',
                }}
              >
                <Search size={15} strokeWidth={2} style={{ color: '#5B716C', flexShrink: 0 }} aria-hidden="true" />
                <input
                  type="text"
                  value={quickSearchCode}
                  onChange={(event) => setQuickSearchCode(event.target.value)}
                  placeholder="Tra mã đơn, số điện thoại"
                  aria-label="Tra mã đơn, số điện thoại"
                  style={{
                    flex: 1,
                    minWidth: 0,
                    border: 'none',
                    outline: 'none',
                    background: 'transparent',
                    fontSize: 13.5,
                    color: '#182F32',
                  }}
                />
              </form>
            </div>

            {/* Right: Live Clock + Hub Pill + Bell + Warm Yellow Avatar Menu */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexShrink: 0 }}>
              <div
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'flex-end',
                  lineHeight: 1.25,
                  fontVariantNumeric: 'tabular-nums',
                }}
              >
                <span style={{ fontSize: 13.5, fontWeight: 700, color: '#182F32' }}>{headerTimeStr}</span>
                <span style={{ fontSize: 11.5, color: '#5B716C' }}>{headerDateStr}</span>
              </div>

              {currentOperatorHub && (
                <div
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 7,
                    height: 36,
                    padding: '0 12px',
                    borderRadius: 10,
                    background: '#FFFFFF',
                    border: '1px solid #E4EAE7',
                    color: '#182F32',
                    fontSize: 13,
                    fontWeight: 600,
                    maxWidth: 240,
                  }}
                  title={`Bưu cục: ${currentOperatorHub.name} (${currentOperatorHub.code})\nĐịa chỉ: ${currentOperatorHubAddress || 'Đang cập nhật'}`}
                >
                  <Building2 size={15} style={{ color: '#00674B', flexShrink: 0 }} aria-hidden="true" />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {currentOperatorHub.name}
                  </span>
                </div>
              )}

              <button
                ref={notificationsBellRef}
                type="button"
                aria-label={`Thông báo mới trong ngày (${todayNotifs.totalCount})`}
                aria-expanded={isNotificationsOpen}
                aria-haspopup="dialog"
                onClick={() => setIsNotificationsOpen((prev) => !prev)}
                title="Thông báo mới trong ngày"
                style={{
                  position: 'relative',
                  width: 36,
                  height: 36,
                  borderRadius: 10,
                  border: '1px solid #E4EAE7',
                  background: '#FFFFFF',
                  color: '#3D5553',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <Bell size={16} strokeWidth={2} aria-hidden="true" />
                {todayNotifs.totalCount > 0 && (
                  <span className="ops-bell-count-badge">
                    {todayNotifs.totalCount > 99 ? '99+' : todayNotifs.totalCount}
                  </span>
                )}
              </button>

              <OpsUserAccountMenu
                session={session}
                operatorName={operatorName}
                operatorInitial={operatorInitial}
                roleText={roleText}
                opsTierMeta={opsTierMeta}
                currentOperatorHub={currentOperatorHub}
                currentOperatorHubAddress={currentOperatorHubAddress}
                onLogout={onLogout}
                isLoggingOut={logoutMutation.isPending}
                variant="func"
                isNotificationsOpen={isNotificationsOpen}
                notificationCount={todayNotifs.totalCount}
                onToggleNotifications={() => setIsNotificationsOpen((prev) => !prev)}
              />
            </div>
          </Layout.Header>

          {/* Main Workspace Canvas */}
          <Layout.Content
            style={{
              background: '#F4F7F6',
              minHeight: 'calc(100vh - 58px)',
              padding: 0,
            }}
          >
            <Outlet />
          </Layout.Content>
        </Layout>
      </Layout>
      <GlobalChatBubble />
      <OpsNotificationsModal
        isOpen={isNotificationsOpen}
        onClose={() => setIsNotificationsOpen(false)}
        notifications={todayNotifs.notifications}
        isLoading={todayNotifs.isLoading}
        todayDateLabel={todayNotifs.todayDateLabel}
        currentOperatorHub={currentOperatorHub}
        anchorRef={notificationsBellRef}
        onDismissOne={todayNotifs.dismissOne}
        onDismissAll={todayNotifs.dismissAll}
        onSelectNotification={(item) => {
          setIsNotificationsOpen(false);
          if (item.targetPath) navigate(item.targetPath);
        }}
      />
      <VmCommandPalette
        items={menuClusters.flatMap((cluster) =>
          cluster.items.map((item) => ({
            id: `${cluster.id}_${item.to}`,
            label: item.label,
            group: cluster.label,
            keywords: item.keywords,
            onSelect: () => navigate(item.to),
          })),
        )}
      />
    </>
  );
}

function AppIndexRedirect(): React.JSX.Element {
  const session = useAuthStore((state) => state.session);
  const isHq = resolveOpsActor(session?.user.username, session?.user.roles) === 'HQ_OPS';
  return <Navigate to={isHq ? routePaths.masterOpsCommandCenter : routePaths.dashboard} replace />;
}

export function AppRouter(): React.JSX.Element {
  const initialRoute = useMemo(() => resolveInitialOpsRoute(), []);
  const lazyRoute = (element: React.ReactNode) => (
    <Suspense fallback={<RouteLoadingFallback />}>{element}</Suspense>
  );
  const opsModuleRoute = (title: string, element: React.ReactNode) => (
    <Suspense fallback={<RouteLoadingFallback />}>
      <OpsModuleRoute title={title}>{element}</OpsModuleRoute>
    </Suspense>
  );

  const routesContent = (
    <Routes>
        <Route path={routePaths.login} element={<LoginPage />} />
        <Route element={<AuthGuard />}>
          <Route path={routePaths.appRoot} element={<DashboardLayout />}>
            <Route index element={<AppIndexRedirect />} />
            <Route path={routePaths.dashboardLeaf} element={<DashboardPage />} />
            <Route
              path={routePaths.masterOpsCommandCenterLeaf}
              element={
                <OpsModuleRoute title="HQ Master Ops Command Center">
                  {lazyRoute(<MasterOpsCommandCenterPage />)}
                </OpsModuleRoute>
              }
            />
            <Route
              path={routePaths.masterdataHubNetworkMapLeaf}
              element={
                <OpsModuleRoute title="Bản Đồ Mạng Lưới & Phân Vùng Hub">
                  {lazyRoute(<HqNetworkGeofenceMapPage />)}
                </OpsModuleRoute>
              }
            />
            <Route
              path={routePaths.groupHqOperationsLeaf}
              element={
                <OpsModuleRoute title="Nhóm Chức Năng Điều Hành HQ">
                  {lazyRoute(<MasterOpsCommandCenterPage />)}
                </OpsModuleRoute>
              }
            />
            <Route
              path={routePaths.downloadCenterLeaf}
              element={
                <OpsModuleRoute title="Trung tâm Tải về">
                  {lazyRoute(<DownloadCenterPage />)}
                </OpsModuleRoute>
              }
            />
            <Route
              path={routePaths.courierTaskTransferLeaf}
              element={
                <OpsModuleRoute title="Quản lý Chuyển đơn Bàn giao">
                  {lazyRoute(<CourierTaskTransferPage />)}
                </OpsModuleRoute>
              }
            />
            <Route
              path={routePaths.analyticsDashboardLeaf}
              element={
                <OpsModuleRoute title="Analytics Dashboard">
                  {lazyRoute(<AnalyticsDashboardPage />)}
                </OpsModuleRoute>
              }
            />
            <Route
              path={routePaths.comingSoonDebtReportLeaf}
              element={
                <OpsModuleRoute title="Báo cáo Công nợ & Nộp tiền COD">
                  {lazyRoute(<DebtAndCashflowReportPage />)}
                </OpsModuleRoute>
              }
            />
            <Route
              path={routePaths.comingSoonAiCashflowLeaf}
              element={
                <OpsModuleRoute title="AI Dự đoán Dòng tiền">
                  <ComingSoonPlaceholder
                    title="AI Dự đoán Dòng tiền"
                    description="Hệ thống Machine Learning phân tích pattern thu-chi, dự báo dòng tiền 30/60/90 ngày cho từng hub."
                    visionText="Sử dụng mô hình Time-series Forecasting (Prophet / LSTM) kết hợp dữ liệu vận hành thực tế để đưa ra dự đoán chính xác, giúp tối ưu kế hoạch tài chính."
                    phaseLabel="Phase 3 — Q4 2026"
                    badgeLabel="Đang hoàn thiện"
                  />
                </OpsModuleRoute>
              }
            />

            <Route
              path={routePaths.groupOperationsPlatformLeaf}
              element={opsModuleRoute('Nền tảng điều hành', <OperationsPlatformGroupPage />)}
            />
            <Route
              path={routePaths.operationsPlatformChatLeaf}
              element={opsModuleRoute('Chat courier', <OpsCourierChatPage />)}
            />
            <Route
              path={routePaths.thermalLabelManagementLeaf}
              element={<Navigate to={routePaths.linehaulBagLabelManagement} replace />}
            />
            <Route
              path={routePaths.thermalLabelPrintLeaf}
              element={<Navigate to={routePaths.linehaulBagLabelPrint} replace />}
            />
            <Route
              path={routePaths.legacyReturnBlockRootLeaf}
              element={<Navigate to={routePaths.returnBlockRegistration} replace />}
            />
            <Route
              path={routePaths.legacyReturnBlockManagementLeaf}
              element={<Navigate to={routePaths.returnBlockManagement} replace />}
            />
            <Route
              path={routePaths.legacyReturnBlockRegistrationLeaf}
              element={<Navigate to={routePaths.returnBlockRegistration} replace />}
            />
            <Route
              path={routePaths.returnBlockRootLeaf}
              element={<Navigate to={routePaths.returnBlockRegistration} replace />}
            />
            <Route
              path={routePaths.returnBlockManagementLeaf}
              element={opsModuleRoute('Quản lý chuyển hoàn', <ReturnBlockManagementPage />)}
            />
            <Route
              path={routePaths.returnBlockRegistrationLeaf}
              element={<Navigate to={`${routePaths.returnBlockManagement}?action=create`} replace />}
            />
            <Route
              path={routePaths.monitorDataHangNhanLeaf}
              element={<Navigate to={`${routePaths.shipments}?flow=arrival`} replace />}
            />
            <Route
              path={routePaths.monitorDataHangDenLeaf}
              element={<Navigate to={`${routePaths.shipments}?flow=arrival`} replace />}
            />
            <Route
              path={routePaths.monitorDataHangGuiLeaf}
              element={<Navigate to={`${routePaths.shipments}?flow=outbound`} replace />}
            />
            <Route
              path={routePaths.monitorDataHangPhatLeaf}
              element={<Navigate to={`${routePaths.shipments}?flow=delivery`} replace />}
            />
            <Route
              path={routePaths.monitorData2In1Leaf}
              element={<Navigate to={`${routePaths.shipments}?flow=arrival`} replace />}
            />
            <Route
              path={routePaths.monitorDataTheoDoiTamUngLeaf}
              element={<Navigate to={`${routePaths.shipments}?flow=arrival`} replace />}
            />
            <Route
              path={routePaths.monitorDataDongBaoLeaf}
              element={opsModuleRoute('Giám sát đóng bao', <MonitorDataDongBaoPage />)}
            />
            <Route
              path={routePaths.linehaulTripManagementLeaf}
              element={opsModuleRoute('Quản lý chuyến xe', <LinehaulTripManagementPage />)}
            />
            <Route
              path={routePaths.linehaulVehicleSealLeaf}
              element={opsModuleRoute('Tem xe / chuyến', <LinehaulVehicleSealPage />)}
            />
            <Route
              path={routePaths.linehaulBagLabelManagementLeaf}
              element={opsModuleRoute('Quản lý & In tem bao tải', <ThermalLabelManagementPage />)}
            />
            <Route
              path={routePaths.linehaulBagLabelPrintLeaf}
              element={<Navigate to={`${routePaths.linehaulBagLabelManagement}?tab=print`} replace />}
            />
            <Route
              path={routePaths.linehaulTripDataMonitorLeaf}
              element={opsModuleRoute('Giám sát dữ liệu chuyến xe', <LinehaulTripDataMonitorPage />)}
            />
            <Route
              path={routePaths.groupIntegrationServicesLeaf}
              element={<Navigate to={routePaths.dashboard} replace />}
            />
            <Route
              path={routePaths.operationsPlatformPickupDispatchLeaf}
              element={opsModuleRoute('Điều phối lấy hàng', <CustomerOrderDispatchPage />)}
            />
            <Route
              path={routePaths.operationsPlatformDeliveryDispatchLeaf}
              element={opsModuleRoute('Điều phối phát hàng', <BranchDeliveryDispatchPage />)}
            />
            <Route
              path={routePaths.groupBranchBusinessLeaf}
              element={<Navigate to={routePaths.branchBusinessOrderCreate} replace />}
            />
            <Route
              path={routePaths.branchBusinessLocalOverviewLeaf}
              element={<Navigate to={routePaths.branchBusinessOrderCreate} replace />}
            />
            <Route
              path={routePaths.branchBusinessLocalOrdersLeaf}
              element={<Navigate to={routePaths.branchBusinessOrderCreate} replace />}
            />
            <Route
              path={routePaths.branchBusinessCourierHandoffLeaf}
              element={<Navigate to={routePaths.operationsPlatformDeliveryDispatch} replace />}
            />
            <Route
              path={routePaths.branchBusinessBranchInventoryLeaf}
              element={<Navigate to={routePaths.branchBusinessShiftClosing} replace />}
            />
            <Route
              path={routePaths.branchBusinessShiftClosingLeaf}
              element={opsModuleRoute('Báo cáo cuối ngày', <BranchShiftClosingPage />)}
            />
            <Route
              path={routePaths.branchBusinessOrderCreateLeaf}
              element={opsModuleRoute('Tạo vận đơn tại quầy', <BranchBusinessOrderCreatePage />)}
            />
            <Route
              path={routePaths.branchBusinessOrderOutboundLeaf}
              element={<Navigate to={routePaths.branchBusinessOrderCreate} replace />}
            />
            <Route
              path={routePaths.branchBusinessOrderDeliveryLeaf}
              element={<Navigate to={routePaths.branchBusinessOrderCreate} replace />}
            />
            <Route
              path={routePaths.branchBusinessFinanceCodLeaf}
              element={opsModuleRoute('Quyết toán thu hộ', <BranchFinanceCodSettlementPage />)}
            />
            <Route
              path={routePaths.branchBusinessFinanceReconcileLeaf}
              element={opsModuleRoute('Đối soát công nợ', <BranchFinanceReconcilePage />)}
            />
            <Route
              path={routePaths.groupFinanceSettlementLeaf}
              element={<Navigate to={routePaths.branchBusinessFinanceCod} replace />}
            />
            <Route
              path={routePaths.groupCapabilityPlatformLeaf}
              element={opsModuleRoute('Vận chuyển tuyến', <CapabilityPlatformGroupPage />)}
            />
            <Route
              path={routePaths.groupOperationsMetricsLeaf}
              element={opsModuleRoute('Chỉ số vận hành', <OperationsMetricsGroupPage />)}
            />
            <Route
              path={routePaths.opsMetricsReportLeaf}
              element={opsModuleRoute('Báo cáo vận hành', <OperationsReportPage />)}
            />
            <Route
              path={routePaths.opsMetricsAbnormalOverviewLeaf}
              element={<Navigate to={routePaths.opsMetricsAbnormalHandling} replace />}
            />
            <Route
              path={routePaths.opsMetricsAbnormalHandlingLeaf}
              element={opsModuleRoute(
                'Theo dõi xử lý kiện',
                <OperationsMetricsDerivedRoutePage
                  groupCode="OPS_METRICS_ABNORMAL_HANDLING"
                  title="Theo dõi xử lý kiện"
                  summary="Giám sát tiến độ xử lý kiện bất thường theo từng đơn vị vận hành."
                />,
              )}
            />
            <Route
              path={routePaths.opsMetricsDeadlineInventoryLeaf}
              element={opsModuleRoute('Tồn kho & SLA lưu kho', <OpsMetricsInventoryMonitorPage />)}
            />
            <Route
              path={routePaths.opsMetricsDeadlineOntimePickupRatioLeaf}
              element={<Navigate to={routePaths.opsMetricsReport} replace />}
            />
            <Route
              path={routePaths.opsMetricsDeadlineDeliverySlaLeaf}
              element={<Navigate to={routePaths.opsMetricsReport} replace />}
            />
            <Route
              path={routePaths.opsMetricsDeadlineActualSignT1Leaf}
              element={<Navigate to={routePaths.opsMetricsReport} replace />}
            />
            <Route
              path={routePaths.opsMetricsDeadlineOntimeSendRatioLeaf}
              element={<Navigate to={routePaths.opsMetricsReport} replace />}
            />
            <Route
              path={routePaths.opsMetricsDeadlineDeliveryLeadtimeLeaf}
              element={<Navigate to={routePaths.opsMetricsReport} replace />}
            />
            <Route
              path={routePaths.opsMetricsDeadlineInboundLeadtimeLeaf}
              element={<Navigate to={routePaths.opsMetricsReport} replace />}
            />
            <Route
              path={routePaths.opsMetricsDeadlineOverdueAlertsLeaf}
              element={<Navigate to={routePaths.opsMetricsDeadlineInventory} replace />}
            />
            <Route
              path={routePaths.opsMetricsPlanningNetworkKpiLeaf}
              element={<Navigate to={routePaths.opsMetricsReport} replace />}
            />
            <Route
              path={routePaths.opsMetricsActionExecutionBoardLeaf}
              element={<Navigate to={routePaths.opsMetricsAbnormalHandling} replace />}
            />
            <Route
              path={routePaths.groupServiceQualityLeaf}
              element={opsModuleRoute('Chất lượng dịch vụ', <ServiceQualityGroupPage />)}
            />
            <Route
              path={routePaths.serviceQualityIntegratedLookupLeaf}
              element={opsModuleRoute('Tra cứu tích hợp', <ServiceQualityIntegratedLookupPage />)}
            />
            <Route
              path={routePaths.serviceQualityAbnormalManagementLeaf}
              element={opsModuleRoute('Giám sát Rủi ro & Bất thường', <ServiceQualityAbnormalManagementPage />)}
            />
            <Route
              path={routePaths.serviceQualityProactiveActionBoardLeaf}
              element={<Navigate to={`${routePaths.serviceQualityAbnormalManagement}?tab=sla-radar`} replace />}
            />
            <Route
              path={routePaths.serviceQualityProactiveInboundLeaf}
              element={<Navigate to={`${routePaths.serviceQualityAbnormalManagement}?tab=sla-radar`} replace />}
            />
            <Route
              path={routePaths.serviceQualityProactiveDeliveredLeaf}
              element={<Navigate to={routePaths.serviceQualityAbnormalManagement} replace />}
            />
            <Route
              path={routePaths.strayShipmentInvestigationLeaf}
              element={opsModuleRoute('Giám định đơn lạc & phân tích log', <StrayShipmentInvestigationPage />)}
            />
            <Route
              path={routePaths.claimsLiabilityManagementLeaf}
              element={opsModuleRoute('Hồ sơ đền bù & phân định trách nhiệm', <ClaimsLiabilityManagementPage />)}
            />
            <Route
              path={routePaths.customerServiceTicketsLeaf}
              element={opsModuleRoute('Trung tâm CSKH & Khiếu nại Vận hành', <CustomerServiceTicketsPage />)}
            />
            <Route
              path={routePaths.claimsHubStatisticsLeaf}
              element={opsModuleRoute('Thống kê bồi thường theo Hub', <HubCompensationStatisticsPage />)}
            />
            <Route
              path={routePaths.groupDatabaseLeaf}
              element={opsModuleRoute('Cơ sở dữ liệu', <DatabaseGroupPage />)}
            />
            <Route
              path={routePaths.groupSmartDevicesLeaf}
              element={opsModuleRoute('Thiết bị thông minh', <SmartDevicesGroupPage />)}
            />
            <Route
              path={routePaths.groupPlanningPlatformLeaf}
              element={opsModuleRoute('Nền tảng quy hoạch', <PlanningPlatformGroupPage />)}
            />
            <Route path={routePaths.shipmentsLeaf} element={lazyRoute(<ShipmentListPage />)} />
            <Route path={routePaths.shipmentDetailLeaf} element={lazyRoute(<ShipmentDetailPage />)} />
            <Route
              path={routePaths.tasksLeaf}
              element={<Navigate to={routePaths.operationsPlatformPickupDispatch} replace />}
            />
            <Route path={routePaths.taskDetailLeaf} element={lazyRoute(<TaskDetailPage />)} />
            <Route
              path={routePaths.courierAreaAssignmentLeaf}
              element={opsModuleRoute('Phân vùng Shipper', <CourierAreaAssignmentPage />)}
            />
            <Route
              path={routePaths.opsChatLeaf}
              element={opsModuleRoute('Chat courier', <OpsCourierChatPage />)}
            />

            <Route path={routePaths.scansLeaf} element={lazyRoute(<HubScanPage />)} />
            <Route path={routePaths.ndrLeaf} element={lazyRoute(<NdrHandlingPage />)} />
            <Route path={routePaths.ndrDetailLeaf} element={lazyRoute(<NdrCaseDetailPage />)} />
            <Route path={routePaths.trackingLeaf} element={lazyRoute(<TrackingLookupPage />)} />
            <Route path={routePaths.trackingDetailLeaf} element={lazyRoute(<TrackingDetailPage />)} />

          </Route>
        </Route>
        <Route path="*" element={<Navigate to={routePaths.login} replace />} />
      </Routes>
  );

  if (isTestEnv) {
    return <BrowserRouter>{routesContent}</BrowserRouter>;
  }

  return (
    <MemoryRouter initialEntries={[initialRoute]}>
      <OpsRoutePersistenceSync />
      {routesContent}
    </MemoryRouter>
  );
}
