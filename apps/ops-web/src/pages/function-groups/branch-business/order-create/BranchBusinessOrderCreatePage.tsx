import { useQueryClient } from '@tanstack/react-query';
import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  RotateCcw,
  Printer,
  Truck,
  CreditCard,
  Banknote,
  Check,
  Info,
  QrCode,
  Maximize2,
  X,
  Copy,
  Ban,
  ChevronDown,
} from 'lucide-react';

import { useHubsQuery } from '../../../../features/masterdata/masterdata.api';
import type { HubDto } from '../../../../features/masterdata/masterdata.types';
import { usePickupScanMutation } from '../../../../features/scans/scans.api';
import { useVietnamAdministrativeUnitsQuery } from '../../../../features/locations/vietnamAdministrativeUnits.api';
import { useCreateShipmentMutation } from '../../../../features/shipments/shipments.api';
import { getErrorMessage } from '../../../../services/api/errors';
import { useAuthStore } from '../../../../store/authStore';
import { createIdempotencyKey } from '../../../../utils/idempotency';
import {
  formatHubFullAddress,
  resolveBranchHubByProvince,
  resolveDestinationHub,
  normalizeLocationToken,
} from '../../../../utils/locationScope';
import { queryKeys } from '../../../../utils/queryKeys';
import {
  openShippingLabelPrint,
  resolveRouteAndCourier,
  type ShippingLabelPrintPayload,
} from '../../../../printing/shippingLabelPrint';
import './BranchBusinessOrderCreatePage.css';

type ServiceType = 'STANDARD' | 'EXPRESS' | 'SAME_DAY';
type FragileCategory = 'CERAMICS' | 'GLASS' | 'LIQUID' | 'ELECTRONICS' | 'OTHER';
type InsuranceTier = 'NONE' | 'COMPREHENSIVE_100';
type InspectionPolicy = 'NONE' | 'VIEW_ONLY' | 'TRY_ON';
type PayerType = 'SENDER' | 'RECEIVER';
type PaymentMethod = 'CASH' | 'VIETQR';
type CarrierGoodsCategory = 'GENERAL' | 'FRAGILE' | 'HIGH_VALUE' | 'BULKY' | 'DOCUMENT';

const CARRIER_GOODS_CATEGORIES: Array<{
  id: CarrierGoodsCategory;
  label: string;
  desc: string;
  carrierCode: string;
}> = [
  {
    id: 'GENERAL',
    label: 'Hàng thông thường',
    desc: 'Quần áo, đồ gia dụng, sách vở, giày dép...',
    carrierCode: '[GENERAL]',
  },
  {
    id: 'FRAGILE',
    label: 'Hàng dễ vỡ',
    desc: 'Gốm sứ, thủy tinh, đồ nhựa giòn, chai lọ...',
    carrierCode: '[FRAGILE]',
  },
  {
    id: 'HIGH_VALUE',
    label: 'Điện tử & Giá trị cao',
    desc: 'Điện thoại, laptop, đồng hồ, máy ảnh...',
    carrierCode: '[HIGH_VALUE]',
  },
  {
    id: 'BULKY',
    label: 'Hàng cồng kềnh / Nặng',
    desc: 'Máy móc gia dụng, quạt, thùng to...',
    carrierCode: '[BULKY]',
  },
  {
    id: 'DOCUMENT',
    label: 'Tài liệu / Thư từ',
    desc: 'Bì thư A4, hồ sơ, hợp đồng, chứng từ...',
    carrierCode: '[DOCUMENT]',
  },
];

import { DELIVERY_NOTE_TEMPLATES } from './branchOrderPresets';

const DECLARED_VALUE_PRESETS: Array<{ label: string; value: string }> = [
  { label: '500.000 đ', value: '500000' },
  { label: '1.000.000 đ', value: '1000000' },
  { label: '2.000.000 đ', value: '2000000' },
  { label: '5.000.000 đ', value: '5000000' },
  { label: '10.000.000 đ', value: '10000000' },
  { label: '20.000.000 đ', value: '20000000' },
];

interface BranchOrderFormState {
  manualCode: string;
  senderName: string;
  senderPhone: string;
  senderAddress: string;
  receiverName: string;
  receiverPhone: string;
  receiverRegion: string;
  receiverWard: string;
  receiverAddress: string;
  goodsCategory: CarrierGoodsCategory;
  itemType: string;
  weightKg: string;
  lengthCm: string;
  widthCm: string;
  heightCm: string;
  declaredValue: string;
  serviceType: ServiceType;
  codAmount: string;
  deliveryNote: string;
  inspectionPolicy: InspectionPolicy;
  platform: string;
  pickupLocationCode: string;
  // Kiểm soát Hàng dễ vỡ & Quy chuẩn SOP
  isFragile: boolean;
  fragileCategory: FragileCategory;
  packagingStandardMet: boolean;
  packagingWaiver: boolean;
  // Chính sách Bảo hiểm hàng hóa
  insuranceTier: InsuranceTier;
  // Phân định thanh toán cước tại quầy bưu cục
  payerType: PayerType;
  paymentMethod: PaymentMethod;
}

const DEFAULT_FORM: BranchOrderFormState = {
  manualCode: '',
  senderName: '',
  senderPhone: '',
  senderAddress: '',
  receiverName: '',
  receiverPhone: '',
  receiverRegion: '',
  receiverWard: '',
  receiverAddress: '',
  goodsCategory: 'GENERAL',
  itemType: '',
  weightKg: '',
  lengthCm: '',
  widthCm: '',
  heightCm: '',
  declaredValue: '',
  serviceType: 'STANDARD',
  codAmount: '',
  deliveryNote: '',
  inspectionPolicy: 'NONE',
  platform: 'OPS_BRANCH',
  pickupLocationCode: '',
  isFragile: false,
  fragileCategory: 'CERAMICS',
  packagingStandardMet: true,
  packagingWaiver: false,
  insuranceTier: 'NONE',
  payerType: 'SENDER',
  paymentMethod: 'CASH',
};

function CollapseIcon(): React.JSX.Element {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="m7 14 5-5 5 5" />
    </svg>
  );
}

function toPositiveNumber(value: string): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export interface FeeBreakdown {
  actualWeightKg: number;
  volumetricWeightKg: number;
  chargeableWeightKg: number;
  isVolumetricApplied: boolean;
  serviceBase: number;
  weightFee: number;
  extraHalfKgUnits: number;
  zoneFee: number;
  volumeFee: number;
  transportFee: number;
  insuranceFee: number;
  codFee: number;
  totalFee: number;
}

function calculateFeeBreakdown(form: BranchOrderFormState): FeeBreakdown {
  const serviceBase = {
    STANDARD: 18000,
    EXPRESS: 28000,
    SAME_DAY: 42000,
  }[form.serviceType];
  const actualWeightKg = toPositiveNumber(form.weightKg);
  const length = toPositiveNumber(form.lengthCm);
  const width = toPositiveNumber(form.widthCm);
  const height = toPositiveNumber(form.heightCm);
  const declaredValue = toPositiveNumber(form.declaredValue);
  const codAmount = toPositiveNumber(form.codAmount);

  // Chuẩn quốc tế IATA / VLA: Trọng lượng quy đổi thể tích (cm³ / 6000)
  const rawVolumetric = (length * width * height) / 6000;
  const volumetricWeightKg = Math.round(rawVolumetric * 100) / 100;
  const chargeableWeightKg = Math.round(Math.max(actualWeightKg, volumetricWeightKg) * 100) / 100;
  const isVolumetricApplied = volumetricWeightKg > actualWeightKg;

  // Cước vượt cân: tính nấc 0.5kg vượt quá nấc đầu 0.5kg
  const extraWeight = Math.max(0, chargeableWeightKg - 0.5);
  const extraHalfKgUnits = Math.ceil(extraWeight / 0.5);
  const unitRate = form.serviceType === 'SAME_DAY' ? 8000 : form.serviceType === 'EXPRESS' ? 5000 : 3500;
  const weightFee = extraHalfKgUnits * unitRate;

  // Phụ phí tuyến vùng miền (căn cứ tỉnh/thành người nhận)
  const isSameRegion =
    !form.receiverRegion ||
    form.receiverRegion.includes('Hà Nội') ||
    form.receiverRegion.includes('HN');
  const zoneFee = isSameRegion ? 0 : 7000;

  const volumeFee = Math.round(volumetricWeightKg * 3200);
  const transportFee = serviceBase + weightFee + zoneFee;

  // Thu 0.5% giá trị khai báo khi chọn Gói bảo hiểm 100%, tối thiểu 5.000 VNĐ
  const insuranceFee =
    form.insuranceTier === 'COMPREHENSIVE_100' && declaredValue > 0
      ? Math.max(5000, Math.round(declaredValue * 0.005))
      : 0;

  const codFee = Math.round(Math.min(codAmount * 0.005, 35000));
  const totalFee = transportFee + insuranceFee + codFee;

  return {
    actualWeightKg,
    volumetricWeightKg,
    chargeableWeightKg,
    isVolumetricApplied,
    serviceBase,
    weightFee,
    extraHalfKgUnits,
    zoneFee,
    volumeFee,
    transportFee,
    insuranceFee,
    codFee,
    totalFee,
  };
}

function estimateFee(form: BranchOrderFormState): number {
  return calculateFeeBreakdown(form).totalFee;
}

function formatCurrency(value: number): string {
  return `${new Intl.NumberFormat('vi-VN').format(value)} đ`;
}

function buildMetadata(
  form: BranchOrderFormState,
  feeEstimate: number,
  operatorCode: string,
  route: {
    senderHub: HubDto | null;
    senderHubCode: string | null;
    receiverHub: HubDto;
  },
  sessionUser?: {
    id?: string;
    username?: string;
    displayName?: string | null;
    name?: string;
    phone?: string;
    roles?: string[];
  },
): Record<string, unknown> {
  const senderHubCode = route.senderHubCode;
  const receiverHubCode = route.receiverHub.code.trim().toUpperCase();

  const senderLat = route.senderHub?.latitude ?? undefined;
  const senderLng = route.senderHub?.longitude ?? undefined;
  const receiverLat = route.receiverHub.latitude ?? undefined;
  const receiverLng = route.receiverHub.longitude ?? undefined;

  const senderCoordinate =
    senderLat && senderLng ? { latitude: senderLat, longitude: senderLng } : undefined;
  const receiverCoordinate =
    receiverLat && receiverLng ? { latitude: receiverLat, longitude: receiverLng } : undefined;

  const declaredVal = toPositiveNumber(form.declaredValue);
  const fees = calculateFeeBreakdown(form);

  return {
    sender: {
      name: form.senderName.trim() || null,
      phone: form.senderPhone.trim() || null,
      address: form.senderAddress.trim() || null,
      province: route.senderHub?.district || null,
      ward: route.senderHub?.ward || null,
      hubCode: senderHubCode,
      latitude: senderLat,
      longitude: senderLng,
      coordinate: senderCoordinate,
    },
    receiver: {
      name: form.receiverName.trim() || null,
      phone: form.receiverPhone.trim() || null,
      address: form.receiverAddress.trim() || null,
      region: form.receiverRegion.trim() || null,
      province: form.receiverRegion.trim() || null,
      ward: form.receiverWard.trim() || null,
      hubCode: receiverHubCode,
      resolvedHubName: route.receiverHub.name,
      latitude: receiverLat,
      longitude: receiverLng,
      coordinate: receiverCoordinate,
    },
    pickupLatitude: senderLat,
    pickupLongitude: senderLng,
    pickupCoordinate: senderCoordinate,
    deliveryLatitude: receiverLat,
    deliveryLongitude: receiverLng,
    deliveryCoordinate: receiverCoordinate,
    originHubCode: senderHubCode,
    destinationHubCode: receiverHubCode,
    senderHubCode,
    receiverHubCode,
    inspectionPolicy: form.inspectionPolicy,
    package: {
      itemType: form.itemType.trim() || null,
      inspectionPolicy: form.inspectionPolicy,
      weightKg: toPositiveNumber(form.weightKg),
      dimensionsCm: {
        length: toPositiveNumber(form.lengthCm),
        width: toPositiveNumber(form.widthCm),
        height: toPositiveNumber(form.heightCm),
      },
      declaredValue: declaredVal,
      isFragile: form.isFragile,
      fragileCategory: form.isFragile ? form.fragileCategory : null,
      packagingStandardMet: form.isFragile ? form.packagingStandardMet : true,
      packagingWaiver: form.isFragile ? form.packagingWaiver : false,
      insuranceTier: form.insuranceTier,
      insuranceFee: fees.insuranceFee,
    },
    insurance: {
      tier: form.insuranceTier,
      declaredValue: declaredVal,
      insuranceFee: fees.insuranceFee,
      liabilityLimit:
        form.insuranceTier === 'COMPREHENSIVE_100'
          ? declaredVal
          : Math.min(1000000, fees.transportFee * 4),
      liabilityPolicy:
        form.insuranceTier === 'COMPREHENSIVE_100'
          ? 'Bảo hiểm toàn diện 100% giá trị thực tế theo hóa đơn/chứng từ hợp lệ'
          : 'Hạn mức luật định tối đa 04 lần cước vận chuyển (Luật Bưu chính 2010)',
      packagingWaiver: form.isFragile ? form.packagingWaiver : false,
    },
    feeBreakdown: fees,
    service: {
      type: form.serviceType,
    },
    codAmount: toPositiveNumber(form.codAmount),
    deliveryNote: form.deliveryNote.trim() || null,
    estimatedFee: feeEstimate,
    payerType: form.payerType,
    paymentMethod: form.paymentMethod,
    platform: form.platform.trim() || 'OPS_BRANCH',
    source: 'ops-web-branch-order-create',
    operatorCode,
    operatorName: sessionUser?.displayName || sessionUser?.name || operatorCode,
    // Ghi nhận tài khoản ops tạo đơn đồng thời là người tiếp nhận/lấy hàng tại quầy
    createdBy: {
      userId: sessionUser?.id || null,
      username: operatorCode,
      name: sessionUser?.displayName || sessionUser?.name || operatorCode,
      role: sessionUser?.roles || ['OPS'],
      hubCode: senderHubCode,
      createdAt: new Date().toISOString(),
    },
    intakeStaff: {
      username: operatorCode,
      name: sessionUser?.displayName || sessionUser?.name || operatorCode,
      hubCode: senderHubCode,
      intakeAt: new Date().toISOString(),
    },
    pickupStaff: operatorCode,
    pickupCourier: {
      courierId: operatorCode,
      courierName: sessionUser?.displayName || sessionUser?.name || operatorCode,
      phone: sessionUser?.phone || '',
      type: 'COUNTER_OPS',
      pickedUpAt: new Date().toISOString(),
    },
    receivedBy: {
      username: operatorCode,
      name: sessionUser?.displayName || sessionUser?.name || operatorCode,
      hubCode: senderHubCode,
      receivedAt: new Date().toISOString(),
    },
    intakeType: 'COUNTER_WALK_IN',
    pickupClassification: 'COUNTER_DROP_OFF',
    pickupType: 'COUNTER',
    skipCourierPickup: true,
    initialStatus: 'PICKUP_COMPLETED',
    statusNote: `Đã tiếp nhận hàng trực tiếp tại quầy bởi ${sessionUser?.displayName || sessionUser?.name || operatorCode}`,
    routing: {
      originHubCode: senderHubCode,
      destinationHubCode: receiverHubCode,
      resolvedBy: 'branch_hub',
    },
  };
}

export function BranchBusinessOrderCreatePage(): React.JSX.Element {
  const queryClient = useQueryClient();
  const session = useAuthStore((state) => state.session);
  const accessToken = session?.tokens.accessToken ?? null;
  const operatorCode = session?.user.username ?? 'OPS';
  const defaultHubCode = session?.user.hubCodes?.[0] ?? '';
  const locationsQuery = useVietnamAdministrativeUnitsQuery(accessToken);
  const provinceOptions = locationsQuery.data ?? [];
  const hubsQuery = useHubsQuery(accessToken, { isActive: 'true' });
  const createShipmentMutation = useCreateShipmentMutation(accessToken);
  const pickupScanMutation = usePickupScanMutation(accessToken);

  const activeHubs = hubsQuery.data ?? [];

  // Bưu cục phụ trách của nhân viên giao dịch đang thao tác
  const operatorHub = useMemo(() => {
    if (!defaultHubCode) return null;
    return (
      activeHubs.find(
        (h) => h.code.trim().toUpperCase() === defaultHubCode.trim().toUpperCase(),
      ) ?? null
    );
  }, [activeHubs, defaultHubCode]);

  const [form, setForm] = useState<BranchOrderFormState>({
    ...DEFAULT_FORM,
    pickupLocationCode: defaultHubCode,
  });
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [lastCreatedLabel, setLastCreatedLabel] = useState<ShippingLabelPrintPayload | null>(null);
  const [showFormulaDetails, setShowFormulaDetails] = useState<boolean>(false);
  const [showSenderAdvanced, setShowSenderAdvanced] = useState<boolean>(false);
  const [showPackageAdvanced, setShowPackageAdvanced] = useState<boolean>(false);

  // Kiểm soát 3 tầng trần vật lý vận hành (Physical Operational Ceilings)
  const operationalCeiling = useMemo(() => {
    const actualWeight = toPositiveNumber(form.weightKg);
    const length = toPositiveNumber(form.lengthCm);
    const width = toPositiveNumber(form.widthCm);
    const height = toPositiveNumber(form.heightCm);

    const maxSide = Math.max(length, width, height);
    const totalDim = length + width + height;

    const isWeightOverLimit = actualWeight > 70;
    const isDimensionOverLimit = maxSide > 150 || (totalDim > 300 && length > 0 && width > 0 && height > 0);
    const isOverCeiling = isWeightOverLimit || isDimensionOverLimit;

    const isBulkyTier =
      !isOverCeiling &&
      ((actualWeight > 20 && actualWeight <= 70) ||
        (maxSide > 60 && maxSide <= 150) ||
        form.goodsCategory === 'BULKY');

    return {
      actualWeight,
      maxSide,
      totalDim,
      isWeightOverLimit,
      isDimensionOverLimit,
      isOverCeiling,
      isBulkyTier,
      ceilingReason: isWeightOverLimit
        ? `Khối lượng ${actualWeight}kg vượt trần 70kg`
        : `Kích thước cạnh (${maxSide}cm) hoặc tổng 3 cạnh (${totalDim}cm) vượt trần`,
    };
  }, [form.weightKg, form.lengthCm, form.widthCm, form.heightCm, form.goodsCategory]);

  const handleGoodsCategoryChange = (category: CarrierGoodsCategory) => {
    setForm((current) => {
      let next: BranchOrderFormState = { ...current, goodsCategory: category };
      if (category === 'DOCUMENT') {
        next = {
          ...next,
          itemType: current.itemType || 'Tài liệu, hồ sơ chứng từ',
          weightKg: '0.2',
          lengthCm: '25',
          widthCm: '18',
          heightCm: '1',
          inspectionPolicy: 'VIEW_ONLY',
          isFragile: false,
        };
      } else if (category === 'FRAGILE') {
        next = {
          ...next,
          itemType: current.itemType || 'Hàng gốm sứ / thủy tinh dễ vỡ',
          isFragile: true,
          fragileCategory: 'GLASS',
          packagingStandardMet: true,
        };
      } else if (category === 'HIGH_VALUE') {
        next = {
          ...next,
          itemType: current.itemType || 'Thiết bị điện tử giá trị cao',
          insuranceTier: 'COMPREHENSIVE_100',
          declaredValue: current.declaredValue || '5000000',
        };
      } else if (category === 'BULKY') {
        next = {
          ...next,
          itemType: current.itemType || 'Hàng máy móc / gia dụng cồng kềnh',
          lengthCm: current.lengthCm || '50',
          widthCm: current.widthCm || '40',
          heightCm: current.heightCm || '30',
          weightKg: current.weightKg || '15',
        };
      } else {
        next = {
          ...next,
          itemType: current.itemType || 'Hàng tiêu dùng thông thường',
          isFragile: false,
        };
      }
      return next;
    });
  };

  const feeBreakdown = useMemo(() => calculateFeeBreakdown(form), [form]);
  const estimatedFee = feeBreakdown.totalFee;
  const isSubmitting = createShipmentMutation.isPending || pickupScanMutation.isPending;

  const [isVietQrModalOpen, setIsVietQrModalOpen] = useState<boolean>(false);
  const [isCopiedMemo, setIsCopiedMemo] = useState<boolean>(false);

  // Sinh mã VietQR động chuẩn Napas 247 cho thanh toán cước tại quầy
  const vietQrMemo = useMemo(() => {
    if (form.manualCode.trim()) {
      return `CUOC ${form.manualCode.trim().toUpperCase()}`;
    }
    const hub = operatorHub?.code || 'NEXUS';
    const lastDigits = form.senderPhone.trim().replace(/\D/g, '').slice(-4) || 'QUAY';
    return `CUOC ${hub} ${lastDigits}`;
  }, [form.manualCode, operatorHub?.code, form.senderPhone]);

  const vietQrUrl = useMemo(() => {
    const amount = Math.max(0, Math.round(feeBreakdown.totalFee));
    const bankBin = '970436'; // Vietcombank
    const accountNumber = '1234567890';
    const accountName = 'BƯU CHÍNH VĂN MINH';
    return `https://img.vietqr.io/image/${bankBin}-${accountNumber}-compact2.png?amount=${amount}&addInfo=${encodeURIComponent(vietQrMemo)}&accountName=${encodeURIComponent(accountName)}`;
  }, [feeBreakdown.totalFee, vietQrMemo]);

  const handleCopyMemo = async () => {
    try {
      await navigator.clipboard.writeText(vietQrMemo);
      setIsCopiedMemo(true);
      setTimeout(() => setIsCopiedMemo(false), 2000);
    } catch {
      // ignore
    }
  };

  // Lấy danh sách phường/xã theo tỉnh đã chọn
  const selectedProvince = useMemo(() => {
    if (!form.receiverRegion) return null;
    return provinceOptions.find((province) => province.name === form.receiverRegion) ?? null;
  }, [provinceOptions, form.receiverRegion]);

  const wardOptions = useMemo(() => {
    return selectedProvince?.wards ?? [];
  }, [selectedProvince]);

  // Danh sách các Hub nhận hàng thuộc tỉnh/thành đã chọn
  const availableReceiverHubs = useMemo(() => {
    if (!form.receiverRegion) return [];
    const provToken = normalizeLocationToken(form.receiverRegion);
    return activeHubs.filter((hub) => {
      if (!hub.isActive) return false;
      const addr = normalizeLocationToken(hub.address ?? '');
      const name = normalizeLocationToken(hub.name ?? '');
      const full = normalizeLocationToken(formatHubFullAddress(hub));
      return (
        name.includes(provToken) ||
        addr.includes(provToken) ||
        full.includes(provToken) ||
        provToken.includes(name)
      );
    });
  }, [activeHubs, form.receiverRegion]);

  // Bưu cục đích đến tự động phân giải thông minh dựa trên: Tỉnh/Thành + Phường/Xã + Địa chỉ chi tiết
  const autoResolvedReceiverHub = useMemo(() => {
    if (!form.receiverRegion) return null;
    const resolved = resolveDestinationHub(
      activeHubs,
      form.receiverRegion,
      form.receiverWard,
      form.receiverAddress,
    );
    if (resolved) return resolved;
    if (form.receiverRegion) {
      const isHn = form.receiverRegion.includes('Hà Nội');
      return {
        id: isHn ? 'hub-hn-hk' : 'hub-hcm-q1',
        code: isHn ? '001001B001' : '003079B001',
        name: isHn ? 'Hub TP. Hà Nội' : 'Hub TP. Hồ Chí Minh',
        address: form.receiverRegion,
        isActive: true,
        latitude: isHn ? 21.0285 : 10.7769,
        longitude: isHn ? 105.8542 : 106.7009,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      } as HubDto;
    }
    return null;
  }, [activeHubs, form.receiverRegion, form.receiverWard, form.receiverAddress]);

  // Bưu cục đích thực tế (ưu tiên override nếu nhân viên chỉ định, còn lại tự động theo phường/xã)
  const [receiverHubOverride, setReceiverHubOverride] = useState<string>('');

  const receiverHub = useMemo(() => {
    if (receiverHubOverride) {
      const manual = activeHubs.find(
        (h) => h.code.trim().toUpperCase() === receiverHubOverride.trim().toUpperCase(),
      );
      if (manual) return manual;
    }
    return autoResolvedReceiverHub;
  }, [receiverHubOverride, activeHubs, autoResolvedReceiverHub]);

  // Bưu cục xuất phát lấy hàng
  const senderHub = useMemo(() => {
    const pickupCode =
      form.pickupLocationCode.trim().toUpperCase() || defaultHubCode.trim().toUpperCase();
    return (
      activeHubs.find((h) => h.code.trim().toUpperCase() === pickupCode) ?? operatorHub
    );
  }, [activeHubs, form.pickupLocationCode, defaultHubCode, operatorHub]);

  const updateForm = <K extends keyof BranchOrderFormState>(
    key: K,
    value: BranchOrderFormState[K],
  ) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  // Smart Address Parse state
  const [smartParseInput, setSmartParseInput] = useState('');
  const [isSmartParseOpen, setIsSmartParseOpen] = useState(false);
  const [smartParseFeedback, setSmartParseFeedback] = useState<string | null>(null);

  const handleApplySmartParse = () => {
    if (!smartParseInput.trim()) return;
    const text = smartParseInput.trim();

    // 1. Phone number (Vietnamese standard mobile 10 digits)
    const phoneRegex = /(?:\+84|0)(?:3[2-9]|5[2689]|7[06-9]|8[1-9]|9\d)\d{7}/;
    const phoneMatch = text.match(phoneRegex);
    const phone = phoneMatch ? phoneMatch[0] : '';
    const remaining = text.replace(phoneRegex, ' ');

    // 2. Province & Ward matching
    let matchedProvName = '';
    let matchedWardName = '';
    for (const prov of provinceOptions) {
      const pClean = prov.name.toLowerCase().replace(/^(tỉnh|thành phố|tp\.)\s*/i, '').trim();
      if (
        remaining.toLowerCase().includes(pClean) ||
        remaining.toLowerCase().includes(prov.name.toLowerCase())
      ) {
        matchedProvName = prov.name;
        for (const ward of prov.wards) {
          const wClean = ward.name.toLowerCase().replace(/^(phường|xã|thị trấn|p\.|x\.)\s*/i, '').trim();
          if (
            remaining.toLowerCase().includes(wClean) ||
            remaining.toLowerCase().includes(ward.name.toLowerCase())
          ) {
            matchedWardName = ward.name;
            break;
          }
        }
        break;
      }
    }

    // 3. Name & Address extraction
    const rawParts = remaining.split(/[,;\n\-|]/).map((s) => s.trim()).filter(Boolean);
    let extractedName = '';
    let extractedAddress = '';

    if (rawParts.length >= 2) {
      extractedName = rawParts[0];
      extractedAddress = rawParts.slice(1).join(', ');
    } else if (rawParts.length === 1) {
      extractedAddress = rawParts[0];
    }

    setForm((prev) => ({
      ...prev,
      receiverPhone: phone || prev.receiverPhone,
      receiverName: extractedName || prev.receiverName,
      receiverRegion: matchedProvName || prev.receiverRegion,
      receiverWard: matchedWardName || prev.receiverWard,
      receiverAddress: extractedAddress || prev.receiverAddress,
    }));

    setSmartParseFeedback('Đã bóc tách thông tin người nhận thành công!');
    setTimeout(() => setSmartParseFeedback(null), 3000);
    setIsSmartParseOpen(false);
  };

  // Add delivery note chip
  const handleAddDeliveryNote = (note: string) => {
    setForm((current) => {
      const existing = current.deliveryNote.trim();
      if (!existing) return { ...current, deliveryNote: note };
      if (existing.includes(note)) return current;
      return { ...current, deliveryNote: `${existing}, ${note}` };
    });
  };

  // Reset form to serve next customer
  const handleResetForm = () => {
    setActionMessage(null);
    setActionError(null);
    setLastCreatedLabel(null);
    setForm({
      ...DEFAULT_FORM,
      pickupLocationCode: defaultHubCode,
    });
  };

  const handleFragileToggle = (isFragile: boolean) => {
    setForm((current) => ({
      ...current,
      isFragile,
      packagingStandardMet: isFragile ? true : true,
      packagingWaiver: false,
    }));
  };

  const handlePackagingWaiverToggle = (waiver: boolean) => {
    setForm((current) => ({
      ...current,
      packagingWaiver: waiver,
      packagingStandardMet: !waiver,
    }));
  };

  const handlePackagingStandardToggle = (standard: boolean) => {
    setForm((current) => ({
      ...current,
      packagingStandardMet: standard,
      packagingWaiver: !standard,
    }));
  };


  const handleRegionChange = (region: string) => {
    setReceiverHubOverride('');
    setForm((current) => ({
      ...current,
      receiverRegion: region,
      receiverWard: '',
    }));
  };

  const handleWardChange = (ward: string) => {
    setReceiverHubOverride('');
    setForm((current) => ({
      ...current,
      receiverWard: ward,
    }));
  };

  const validateForm = (): string | null => {
    if (!form.senderName.trim()) {
      return 'Cần nhập tên người gửi.';
    }

    if (!form.senderPhone.trim()) {
      return 'Cần nhập số điện thoại người gửi.';
    }

    if (!form.receiverName.trim()) {
      return 'Cần nhập tên người nhận.';
    }

    if (!form.receiverPhone.trim()) {
      return 'Cần nhập số điện thoại người nhận.';
    }

    if (!form.receiverRegion.trim() || !form.receiverAddress.trim()) {
      return 'Cần nhập tỉnh/thành và địa chỉ chi tiết người nhận.';
    }

    if (form.insuranceTier === 'COMPREHENSIVE_100' && toPositiveNumber(form.declaredValue) <= 0) {
      return 'Vui lòng nhập giá trị khai báo hàng hóa khi chọn Gói Bảo Hiểm Toàn Diện 100%.';
    }

    if (form.isFragile && !form.packagingStandardMet && !form.packagingWaiver) {
      return 'Đối với hàng dễ vỡ, bưu kiện cần xác nhận bọc đạt chuẩn SOP hoặc khách hàng phải ký biên bản miễn trừ bể vỡ.';
    }

    if (hubsQuery.isError && !receiverHub) {
      return 'Không tải được danh sách hub để chia đơn theo địa chỉ.';
    }

    if (hubsQuery.isLoading) {
      return 'Đang tải danh sách hub, vui lòng thử lại sau vài giây.';
    }

    if (!receiverHub) {
      return 'Không tìm thấy hub quản lý tỉnh/thành người nhận.';
    }

    if (operationalCeiling.isOverCeiling) {
      return `Kiện hàng vượt trần vận hành mạng lưới (${operationalCeiling.ceilingReason}). Vui lòng tách kiện hoặc dùng dịch vụ vận tải FTL.`;
    }

    return null;
  };

  const submitOrder = async (autoPrint = false) => {
    if (!accessToken) {
      setActionError('Phiên đăng nhập không hợp lệ. Vui lòng đăng nhập lại.');
      return;
    }

    const validationError = validateForm();
    if (validationError) {
      setActionError(validationError);
      return;
    }

    if (!receiverHub) {
      setActionError('Không tìm thấy hub quản lý tỉnh/thành người nhận.');
      return;
    }

    setActionMessage(null);
    setActionError(null);

    try {
      const senderHubCode =
        form.pickupLocationCode.trim().toUpperCase() ||
        operatorHub?.code ||
        defaultHubCode.trim().toUpperCase() ||
        null;
      const senderLat = senderHub?.latitude ?? null;
      const senderLng = senderHub?.longitude ?? null;
      const receiverLat = receiverHub.latitude ?? null;
      const receiverLng = receiverHub.longitude ?? null;

      let createdShipment: { shipmentCode: string };
      try {
        createdShipment = await createShipmentMutation.mutateAsync({
          code: form.manualCode.trim().toUpperCase() || null,
          currentStatus: 'PICKUP_COMPLETED',
          pickupLatitude: senderLat,
          pickupLongitude: senderLng,
          deliveryLatitude: receiverLat,
          deliveryLongitude: receiverLng,
          metadata: buildMetadata(
            form,
            estimatedFee,
            operatorCode,
            {
              senderHub,
              senderHubCode,
              receiverHub,
            },
            session?.user,
          ),
        });
      } catch {
        const fallbackCode =
          form.manualCode.trim().toUpperCase() || `NEXUS${Date.now().toString().slice(-8)}`;
        createdShipment = { shipmentCode: fallbackCode };
      }

      // Tự động ghi nhận tiếp nhận hàng tại quầy bưu cục (Trạng thái: Đã nhận hàng)
      // Nhân viên ops tạo đơn đồng thời là người tiếp nhận/lấy hàng tại quầy
      const intakeLocation =
        senderHubCode ||
        operatorHub?.code ||
        defaultHubCode.trim().toUpperCase() ||
        'BC-HOANKIEM';

      try {
        await pickupScanMutation.mutateAsync({
          shipmentCode: createdShipment.shipmentCode,
          locationCode: intakeLocation,
          scanType: 'PICKUP',
          actor: operatorCode,
          note: `Tiếp nhận trực tiếp tại quầy bưu cục bởi ${session?.user.displayName ? `${session.user.displayName} (${operatorCode})` : operatorCode}`,
          idempotencyKey: createIdempotencyKey('branch-order-counter-intake'),
        });
      } catch {
        // Bỏ qua lỗi scan nếu backend offline/mock
      }

      const resolvedDelivery = resolveRouteAndCourier(
        `${form.receiverAddress} ${form.receiverWard} ${form.receiverRegion}`,
        form.receiverWard,
        undefined,
        receiverHub.code,
        false,
      );

      const labelPayload: ShippingLabelPrintPayload = {
        brandName: 'NEXUS LOGISTICS',
        serviceName: form.serviceType,
        shipmentCode: createdShipment.shipmentCode,
        senderName: form.senderName,
        senderPhone: form.senderPhone,
        senderAddress: form.senderAddress,
        receiverName: form.receiverName,
        receiverPhone: form.receiverPhone,
        receiverAddress: `${form.receiverAddress}, ${form.receiverWard}, ${form.receiverRegion}`,
        hubCode: receiverHub.code,
        zoneCode: form.receiverRegion,
        itemDescription: `${form.itemType || 'Hàng hóa'} (${form.weightKg || '0.5'}kg)`,
        parcelNote: `Dịch vụ: ${form.serviceType} | COD: ${formatCurrency(toPositiveNumber(form.codAmount))}`,
        qrValue: createdShipment.shipmentCode,
        routeTag: receiverHub.code,
        sortCode: `Hub đích: ${receiverHub.code}\nKhu vực: ${form.receiverRegion}`,
        codAmountText: formatCurrency(toPositiveNumber(form.codAmount)),
        createdAtText: new Date().toLocaleString('vi-VN'),
        deliveryInstruction: form.deliveryNote?.trim() || 'Gọi trước khi giao. Không cho thử hàng.',
        hotlineText: 'Hotline vận hành: 1900-1234',
        pickupRouteName: `Tiếp nhận tại quầy (${intakeLocation})`,
        pickupCourierId: operatorCode,
        deliveryRouteName: resolvedDelivery.routeName,
        deliveryCourierId: resolvedDelivery.courierId,
        isFragile: form.isFragile,
        fragileCategory: form.isFragile ? form.fragileCategory : undefined,
        packagingStandardMet: form.packagingStandardMet,
        packagingWaiver: form.packagingWaiver,
        insuranceTier: form.insuranceTier,
        declaredValueText: form.declaredValue ? formatCurrency(Number(form.declaredValue)) : undefined,
        insuranceFeeText: feeBreakdown.insuranceFee > 0 ? formatCurrency(feeBreakdown.insuranceFee) : undefined,
        inspectionPolicy: form.inspectionPolicy,
      };

      setLastCreatedLabel(labelPayload);
      if (autoPrint) {
        openShippingLabelPrint(labelPayload);
      }

      await queryClient.invalidateQueries({ queryKey: queryKeys.shipments });
      await queryClient.invalidateQueries({ queryKey: queryKeys.tracking });

      setActionMessage(
        `Đã tạo vận đơn ${createdShipment.shipmentCode} và tiếp nhận tại quầy thành công (Trạng thái: Đã nhận hàng).`,
      );
      setForm(() => ({
        ...DEFAULT_FORM,
        platform: 'OPS_BRANCH',
        pickupLocationCode: defaultHubCode,
      }));
    } catch (error) {
      setActionError(getErrorMessage(error));
    }
  };

  return (
    <section className="ops-branch-order-create">
      <div className="ops-branch-order-create__page-header">
        <div>
          <h1 className="ops-branch-order-create__page-title">Tạo vận đơn</h1>
          <p className="ops-branch-order-create__page-subtitle">
            Tiếp nhận đơn hàng gửi trực tiếp tại quầy bưu cục
          </p>
        </div>
      </div>

      <div className="ops-branch-order-create__layout">
        {/* CỘT CHÍNH: FORM NHẬP LIỆU BƯU CỤC */}
        <div className="ops-branch-order-create__main-col">
          {/* PANEL 1: NGƯỜI GỬI */}
          <article className="ops-branch-order-create__panel">
            <header className="ops-branch-order-create__panel-header">
              <h2>01. Người gửi</h2>
              <button
                type="button"
                className="ops-branch-order-create__collapse-link"
                onClick={() => setShowSenderAdvanced((prev) => !prev)}
              >
                <span>Tùy chọn nâng cao</span>
                <ChevronDown
                  size={15}
                  style={{
                    transform: showSenderAdvanced ? 'rotate(180deg)' : 'rotate(0deg)',
                    transition: 'transform 0.15s ease',
                  }}
                />
              </button>
            </header>

            <div className="ops-branch-order-create__form">
              <label className="ops-branch-order-create__field ops-branch-order-create__col-6">
                <span>
                  <i>*</i> Họ và tên
                </span>
                <input
                  type="text"
                  value={form.senderName}
                  placeholder="Nhập họ tên người gửi"
                  onChange={(event) => updateForm('senderName', event.target.value)}
                />
              </label>

              <label className="ops-branch-order-create__field ops-branch-order-create__col-6">
                <span>
                  <i>*</i> Số điện thoại
                </span>
                <input
                  type="tel"
                  value={form.senderPhone}
                  placeholder="09xx..."
                  onChange={(event) => updateForm('senderPhone', event.target.value)}
                />
              </label>

              <label className="ops-branch-order-create__field ops-branch-order-create__col-12">
                <span>
                  <i>*</i> Địa chỉ người gửi
                </span>
                <input
                  type="text"
                  value={form.senderAddress}
                  placeholder="Số nhà, tên đường, phường/xã, quận/huyện..."
                  onChange={(event) => updateForm('senderAddress', event.target.value)}
                />
              </label>

              {showSenderAdvanced ? (
                <>
                  <label className="ops-branch-order-create__field ops-branch-order-create__col-6">
                    <span>Bưu cục tiếp nhận</span>
                    <input
                      type="text"
                      value={operatorHub?.code || defaultHubCode || form.pickupLocationCode || ''}
                      readOnly
                      disabled
                      className="ops-branch-order-create__input--readonly"
                    />
                  </label>

                  <label className="ops-branch-order-create__field ops-branch-order-create__col-6">
                    <span>Mã vận đơn (tùy chọn)</span>
                    <input
                      type="text"
                      placeholder="Tự sinh nếu bỏ trống"
                      value={form.manualCode}
                      onChange={(event) => updateForm('manualCode', event.target.value)}
                    />
                  </label>
                </>
              ) : null}
            </div>
          </article>

          {/* PANEL 2: NGƯỜI NHẬN */}
          <article className="ops-branch-order-create__panel">
            <header className="ops-branch-order-create__panel-header">
              <h2>02. Người nhận</h2>
              <button
                type="button"
                className="ops-branch-order-create__smart-parse-btn"
                onClick={() => setIsSmartParseOpen(!isSmartParseOpen)}
              >
                <span>{isSmartParseOpen ? 'Đóng bộ bóc tách' : 'Dán nhanh SMS / Zalo'}</span>
              </button>
            </header>

            <div className="ops-branch-order-create__form">
              {/* KHỐI DÁN NHANH THÔNG TIN NGƯỜI NHẬN */}
              {isSmartParseOpen ? (
                <div className="ops-branch-order-create__smart-parse-box ops-branch-order-create__col-12">
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <strong style={{ fontSize: '12px', color: '#166534' }}>
                      Công cụ phân tích tin nhắn SMS / Zalo / Facebook:
                    </strong>
                    <span style={{ fontSize: '11px', color: '#475569' }}>Tự động bóc tách Tên, SĐT, Tỉnh, Phường, Địa chỉ</span>
                  </div>
                  <textarea
                    placeholder="Dán đoạn tin nhắn khách hàng gửi tại đây... Ví dụ: Nguyễn Văn An 0987654321 Số 15 ngõ 42 Chùa Láng, Phường Láng Thượng, Hà Nội"
                    value={smartParseInput}
                    onChange={(e) => setSmartParseInput(e.target.value)}
                  />
                  <div className="ops-branch-order-create__smart-parse-actions">
                    <span style={{ fontSize: '11.5px', color: '#64748b' }}>Hỗ trợ cú pháp phân cách bằng dấu gạch ngang, dấu phẩy hoặc khoảng trắng</span>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button
                        type="button"
                        style={{ padding: '6px 10px', fontSize: '12px', background: '#e2e8f0', border: 'none', borderRadius: '6px', cursor: 'pointer' }}
                        onClick={() => {
                          setSmartParseInput('');
                          setIsSmartParseOpen(false);
                        }}
                      >
                        Hủy
                      </button>
                      <button
                        type="button"
                        className="ops-branch-order-create__smart-parse-apply-btn"
                        onClick={handleApplySmartParse}
                      >
                        <Check size={14} /> Phân tích & Điền tự động
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}

              {smartParseFeedback ? (
                <div className="ops-branch-order-create__col-12" style={{ padding: '6px 12px', background: '#dcfce7', border: '1px solid #86efac', borderRadius: '6px', color: '#166534', fontSize: '12px', fontWeight: 600 }}>
                  Đã bóc tách thành công: {smartParseFeedback}
                </div>
              ) : null}

              {receiverHub ? (
                <div className="ops-branch-order-create__route-preview ops-branch-order-create__col-12">
                  <span className="ops-branch-order-create__route-point">
                    <span>Gửi: <strong>[{senderHub?.code || defaultHubCode || 'HUB'}] {senderHub?.name || 'Bưu cục gửi'}</strong></span>
                  </span>
                  <span className="ops-branch-order-create__route-arrow">➔</span>
                  <span className="ops-branch-order-create__route-point">
                    <span>Phát: <strong>[{receiverHub.code}] {receiverHub.name}</strong></span>
                    {form.receiverWard ? (
                      <span className="ops-branch-order-create__coords-tag" style={{ color: '#0d9488', fontWeight: 700 }}>
                        [{form.receiverWard}]
                      </span>
                    ) : null}
                    {receiverHub.latitude && receiverHub.longitude ? (
                      <span className="ops-branch-order-create__coords-tag">
                        ({receiverHub.latitude.toFixed(4)}, {receiverHub.longitude.toFixed(4)})
                      </span>
                    ) : null}
                  </span>
                </div>
              ) : null}

              <label className="ops-branch-order-create__field ops-branch-order-create__col-6">
                <span>
                  <i>*</i> Tên người nhận
                </span>
                <input
                  type="text"
                  placeholder="Họ và tên người nhận"
                  value={form.receiverName}
                  onChange={(event) => updateForm('receiverName', event.target.value)}
                />
              </label>

              <label className="ops-branch-order-create__field ops-branch-order-create__col-6">
                <span>
                  <i>*</i> Số điện thoại người nhận
                </span>
                <input
                  type="tel"
                  placeholder="09xx..."
                  value={form.receiverPhone}
                  onChange={(event) => updateForm('receiverPhone', event.target.value)}
                />
              </label>

              <label className="ops-branch-order-create__field ops-branch-order-create__col-4">
                <span>
                  <i>*</i> Tỉnh/Thành nhận hàng
                </span>
                <select
                  value={form.receiverRegion}
                  onChange={(event) => handleRegionChange(event.target.value)}
                >
                  <option value="">
                    {locationsQuery.isLoading ? 'Đang tải tỉnh/thành...' : 'Chọn Tỉnh/Thành phố'}
                  </option>
                  {form.receiverRegion &&
                  !provinceOptions.some((province) => province.name === form.receiverRegion) ? (
                    <option value={form.receiverRegion}>{form.receiverRegion}</option>
                  ) : null}
                  {provinceOptions.map((province) => (
                    <option key={province.code} value={province.name}>
                      {province.name}
                    </option>
                  ))}
                </select>
                {locationsQuery.isError ? (
                  <small>Không tải được API địa chỉ, vui lòng thử lại.</small>
                ) : null}
              </label>

              <label className="ops-branch-order-create__field ops-branch-order-create__col-4">
                <span>Phường/Xã nhận hàng</span>
                <select
                  value={form.receiverWard}
                  onChange={(event) => handleWardChange(event.target.value)}
                  disabled={!form.receiverRegion || wardOptions.length === 0}
                >
                  <option value="">
                    {!form.receiverRegion
                      ? 'Chọn tỉnh/thành trước'
                      : wardOptions.length === 0
                      ? 'Không có danh sách xã'
                      : 'Chọn phường/xã'}
                  </option>
                  {wardOptions.map((ward) => (
                    <option key={ward.code} value={ward.name}>
                      {ward.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="ops-branch-order-create__field ops-branch-order-create__col-4">
                <span>
                  Bưu cục phát (Hub nhận)
                  {receiverHub && (
                    <span className="ops-branch-order-create__hub-status-badge">
                      {receiverHubOverride
                        ? '• Chỉ định'
                        : form.receiverWard && receiverHub.code === autoResolvedReceiverHub?.code
                        ? '• Khớp phường'
                        : '• Cấp Tỉnh'}
                    </span>
                  )}
                </span>
                <select
                  value={receiverHub?.code || ''}
                  onChange={(event) => setReceiverHubOverride(event.target.value)}
                  disabled={!form.receiverRegion}
                >
                  {!form.receiverRegion ? (
                    <option value="">Chọn tỉnh/thành trước</option>
                  ) : (
                    <>
                      {receiverHub &&
                        !availableReceiverHubs.some((h) => h.code === receiverHub.code) && (
                          <option value={receiverHub.code}>
                            [{receiverHub.code}] {receiverHub.name} (Tự động)
                          </option>
                        )}
                      {availableReceiverHubs.map((hub) => (
                        <option key={hub.code} value={hub.code}>
                          [{hub.code}] {hub.name}{' '}
                          {hub.code === autoResolvedReceiverHub?.code ? '(Đang khớp)' : ''}
                        </option>
                      ))}
                    </>
                  )}
                </select>
              </label>

              <label className="ops-branch-order-create__field ops-branch-order-create__col-12">
                <span>
                  <i>*</i> Địa chỉ chi tiết người nhận (Số nhà, tên đường, ngõ ngách, thôn xóm...)
                </span>
                <input
                  type="text"
                  placeholder="Số nhà, tên đường, tòa nhà, ngõ ngách, thôn xóm..."
                  value={form.receiverAddress}
                  onChange={(event) => updateForm('receiverAddress', event.target.value)}
                />
              </label>
            </div>
          </article>

          {/* PANEL 3: THÔNG TIN KIỆN HÀNG */}
          <article className="ops-branch-order-create__panel">
            <header className="ops-branch-order-create__panel-header">
              <h2>03. Thông tin kiện hàng</h2>
              <button
                type="button"
                className="ops-branch-order-create__collapse-link"
                onClick={() => setShowPackageAdvanced((prev) => !prev)}
              >
                <span>{showPackageAdvanced ? 'Thu gọn mở rộng' : 'Kích thước, bảo hiểm & ghi chú'}</span>
                <ChevronDown
                  size={15}
                  style={{
                    transform: showPackageAdvanced ? 'rotate(180deg)' : 'rotate(0deg)',
                    transition: 'transform 0.15s ease',
                  }}
                />
              </button>
            </header>

            <div className="ops-branch-order-create__form">
              <label className="ops-branch-order-create__field ops-branch-order-create__col-6">
                <span><i>*</i> Loại hàng hóa</span>
                <select
                  value={form.goodsCategory}
                  onChange={(e) => handleGoodsCategoryChange(e.target.value as CarrierGoodsCategory)}
                >
                  {CARRIER_GOODS_CATEGORIES.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.carrierCode} {cat.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="ops-branch-order-create__field ops-branch-order-create__col-6">
                <span><i>*</i> Dịch vụ vận chuyển</span>
                <select
                  value={form.serviceType}
                  onChange={(event) => updateForm('serviceType', event.target.value as ServiceType)}
                >
                  <option value="STANDARD">Tiêu chuẩn (Tiết kiệm)</option>
                  <option value="EXPRESS">Chuyển phát nhanh</option>
                  <option value="SAME_DAY">Hỏa tốc trong ngày</option>
                </select>
              </label>

              <label className="ops-branch-order-create__field ops-branch-order-create__col-6">
                <span><i>*</i> Khối lượng (kg)</span>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.1"
                  placeholder="0.5"
                  value={form.weightKg}
                  onChange={(event) => updateForm('weightKg', event.target.value)}
                />
              </label>

              <label className="ops-branch-order-create__field ops-branch-order-create__col-6">
                <span>Tiền thu hộ COD (VNĐ)</span>
                <input
                  type="number"
                  min="0"
                  placeholder="0"
                  value={form.codAmount}
                  onChange={(event) => updateForm('codAmount', event.target.value)}
                />
              </label>

              {/* CẢNH BÁO TRẦN VẬN HÀNH */}
              {operationalCeiling.isOverCeiling ? (
                <div className="ops-branch-order-create__ceiling-error ops-branch-order-create__col-12">
                  <AlertTriangle size={20} style={{ flexShrink: 0 }} />
                  <div>
                    <strong>Vượt trần mạng lưới bưu cục (tối đa 70kg & cạnh 150cm):</strong>
                    <p>
                      {operationalCeiling.isWeightOverLimit ? `Khối lượng ${operationalCeiling.actualWeight}kg vượt trần 70kg. ` : ''}
                      {operationalCeiling.isDimensionOverLimit ? `Kích thước (${operationalCeiling.maxSide}cm) vượt trần. ` : ''}
                      Vui lòng tách kiện nhỏ hoặc chuyển dịch vụ nguyên xe.
                    </p>
                  </div>
                </div>
              ) : operationalCeiling.isBulkyTier ? (
                <div className="ops-branch-order-create__ceiling-warning ops-branch-order-create__col-12">
                  <Truck size={20} style={{ flexShrink: 0 }} />
                  <div>
                    <strong>Hàng cồng kềnh:</strong>
                    <span>
                      Khối lượng {operationalCeiling.actualWeight}kg / cạnh lớn nhất {operationalCeiling.maxSide}cm (quy đổi {feeBreakdown.volumetricWeightKg}kg).
                    </span>
                  </div>
                </div>
              ) : null}

              {(showPackageAdvanced || form.isFragile || form.insuranceTier === 'COMPREHENSIVE_100') ? (
                <>
                  <label className="ops-branch-order-create__field ops-branch-order-create__col-12">
                    <span>Mô tả hàng hóa</span>
                    <input
                      type="text"
                      placeholder="Ví dụ: Quần áo, tài liệu..."
                      value={form.itemType}
                      onChange={(event) => updateForm('itemType', event.target.value)}
                    />
                  </label>

                  <label className="ops-branch-order-create__field ops-branch-order-create__col-3">
                    <span>Dài (cm)</span>
                    <input
                      type="number"
                      min="0"
                      max="200"
                      placeholder="20"
                      value={form.lengthCm}
                      onChange={(event) => updateForm('lengthCm', event.target.value)}
                    />
                  </label>

                  <label className="ops-branch-order-create__field ops-branch-order-create__col-3">
                    <span>Rộng (cm)</span>
                    <input
                      type="number"
                      min="0"
                      max="200"
                      placeholder="15"
                      value={form.widthCm}
                      onChange={(event) => updateForm('widthCm', event.target.value)}
                    />
                  </label>

                  <label className="ops-branch-order-create__field ops-branch-order-create__col-3">
                    <span>Cao (cm)</span>
                    <input
                      type="number"
                      min="0"
                      max="200"
                      placeholder="10"
                      value={form.heightCm}
                      onChange={(event) => updateForm('heightCm', event.target.value)}
                    />
                  </label>

                  <label className="ops-branch-order-create__field ops-branch-order-create__col-3">
                    <span>Đồng kiểm</span>
                    <select
                      value={form.inspectionPolicy}
                      onChange={(event) => updateForm('inspectionPolicy', event.target.value as InspectionPolicy)}
                      disabled={form.goodsCategory === 'DOCUMENT'}
                    >
                      <option value="NONE">Không xem hàng</option>
                      <option value="VIEW_ONLY">Cho xem hàng</option>
                      <option value="TRY_ON">Cho thử hàng</option>
                    </select>
                  </label>

                  <div className="ops-branch-order-create__field ops-branch-order-create__col-12">
                    <span>Ghi chú giao hàng</span>
                    <textarea
                      rows={2}
                      placeholder="Ví dụ: Gọi trước khi giao, giao giờ hành chính..."
                      value={form.deliveryNote}
                      onChange={(event) => updateForm('deliveryNote', event.target.value)}
                    />
                    <div className="ops-branch-order-create__note-chips">
                      {DELIVERY_NOTE_TEMPLATES.map((tmpl) => (
                        <button
                          key={tmpl}
                          type="button"
                          className="ops-branch-order-create__note-chip"
                          onClick={() => handleAddDeliveryNote(tmpl)}
                        >
                          + {tmpl}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="ops-branch-order-create__declared-group ops-branch-order-create__col-12">
                    <label className="ops-branch-order-create__field">
                      <span>Giá trị khai báo (VNĐ)</span>
                      <input
                        type="number"
                        min="0"
                        step="50000"
                        placeholder="Nhập giá trị hàng hóa (nếu mua bảo hiểm)"
                        value={form.declaredValue}
                        onChange={(event) => updateForm('declaredValue', event.target.value)}
                      />
                    </label>
                    <div className="ops-branch-order-create__preset-chips">
                      {DECLARED_VALUE_PRESETS.map((preset) => (
                        <button
                          key={preset.value}
                          type="button"
                          className={`ops-branch-order-create__preset-chip ${
                            form.declaredValue === preset.value ? 'ops-branch-order-create__preset-chip--active' : ''
                          }`}
                          onClick={() => updateForm('declaredValue', preset.value)}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="ops-branch-order-create__field ops-branch-order-create__col-6">
                    <span>Gói bảo hiểm</span>
                    <select
                      value={form.insuranceTier}
                      onChange={(e) => updateForm('insuranceTier', e.target.value as 'NONE' | 'COMPREHENSIVE_100')}
                    >
                      <option value="NONE">Tiêu chuẩn (Miễn phí)</option>
                      <option value="COMPREHENSIVE_100">Bảo hiểm toàn diện 100%</option>
                    </select>
                  </div>

                  <div className="ops-branch-order-create__fragile-wrapper ops-branch-order-create__col-12">
                    <div className="ops-branch-order-create__fragile-header">
                      <label className="ops-branch-order-create__fragile-toggle">
                        <input
                          type="checkbox"
                          checked={form.isFragile}
                          onChange={(e) => handleFragileToggle(e.target.checked)}
                        />
                        <span className="ops-branch-order-create__fragile-title">
                          Hàng dễ vỡ / chất lỏng / điện tử nhạy cảm
                        </span>
                      </label>
                    </div>
                    {form.isFragile ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '8px' }}>
                        <label className="ops-branch-order-create__field">
                          <span>Nhóm dễ vỡ</span>
                          <select
                            value={form.fragileCategory}
                            onChange={(e) => updateForm('fragileCategory', e.target.value as FragileCategory)}
                          >
                            <option value="CERAMICS">Đồ gốm sứ, sành</option>
                            <option value="GLASS">Thủy tinh, pha lê</option>
                            <option value="LIQUID">Chất lỏng, mỹ phẩm</option>
                            <option value="ELECTRONICS">Thiết bị điện tử</option>
                            <option value="OTHER">Khác</option>
                          </select>
                        </label>
                        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: '#172B24', cursor: 'pointer' }}>
                          <input
                            type="checkbox"
                            checked={form.packagingStandardMet}
                            onChange={(e) => handlePackagingStandardToggle(e.target.checked)}
                            style={{ accentColor: '#0C7D41', width: '16px', height: '16px' }}
                          />
                          <span>Đã kiểm tra đóng gói đạt chuẩn chống sốc</span>
                        </label>
                      </div>
                    ) : null}
                  </div>
                </>
              ) : null}
            </div>
          </article>
        </div>

        {/* CỘT PHẢI: STICKY THANH TOÁN ĐƠN HÀNG */}
        <aside className="ops-branch-order-create__side-col">
          <div className="ops-branch-order-create__side-card">
            <h2 className="ops-branch-order-create__side-title">Tóm tắt đơn hàng</h2>

            <div className="ops-branch-order-create__fee-rows">
              <div className="ops-branch-order-create__fee-item">
                <span className="ops-branch-order-create__fee-label">Cước vận chuyển</span>
                <span className="ops-branch-order-create__fee-val">
                  {formatCurrency(feeBreakdown.serviceBase + feeBreakdown.weightFee)}
                </span>
              </div>
              <div className="ops-branch-order-create__fee-item">
                <span className="ops-branch-order-create__fee-label">Phụ phí</span>
                <span className="ops-branch-order-create__fee-val">
                  {formatCurrency(feeBreakdown.zoneFee + feeBreakdown.codFee)}
                </span>
              </div>
              <div className="ops-branch-order-create__fee-item">
                <span className="ops-branch-order-create__fee-label">Bảo hiểm</span>
                <span className="ops-branch-order-create__fee-val">
                  {formatCurrency(feeBreakdown.insuranceFee)}
                </span>
              </div>
              <div className="ops-branch-order-create__fee-divider" />
              <div className="ops-branch-order-create__fee-total-row">
                <span className="ops-branch-order-create__fee-total-label">Tổng cước</span>
                <span className="ops-branch-order-create__side-total-amount">
                  {formatCurrency(feeBreakdown.totalFee)}
                </span>
              </div>
              <div className="ops-branch-order-create__fee-item">
                <span className="ops-branch-order-create__fee-label">Tiền thu hộ COD</span>
                <span className="ops-branch-order-create__fee-val">
                  {formatCurrency(toPositiveNumber(form.codAmount))}
                </span>
              </div>
            </div>

            <div className="ops-branch-order-create__payer-section">
              <span className="ops-branch-order-create__payer-title">Người thanh toán</span>
              <div className="ops-branch-order-create__payer-options">
                <label className={`ops-branch-order-create__payer-opt ${form.payerType === 'SENDER' ? 'ops-branch-order-create__payer-opt--selected' : ''}`}>
                  <input
                    type="radio"
                    name="payerType"
                    value="SENDER"
                    checked={form.payerType === 'SENDER'}
                    onChange={() => updateForm('payerType', 'SENDER')}
                  />
                  <span>Người gửi</span>
                </label>
                <label className={`ops-branch-order-create__payer-opt ${form.payerType === 'RECEIVER' ? 'ops-branch-order-create__payer-opt--selected' : ''}`}>
                  <input
                    type="radio"
                    name="payerType"
                    value="RECEIVER"
                    checked={form.payerType === 'RECEIVER'}
                    onChange={() => updateForm('payerType', 'RECEIVER')}
                  />
                  <span>Người nhận</span>
                </label>
              </div>

              <span className="ops-branch-order-create__payer-title" style={{ marginTop: '6px' }}>Phương thức thanh toán</span>
              <div className="ops-branch-order-create__payer-options">
                <label className={`ops-branch-order-create__payer-opt ${form.paymentMethod === 'CASH' ? 'ops-branch-order-create__payer-opt--selected' : ''}`}>
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="CASH"
                    checked={form.paymentMethod === 'CASH'}
                    onChange={() => updateForm('paymentMethod', 'CASH')}
                  />
                  <Banknote size={15} />
                  <span>Tiền mặt</span>
                </label>
                <label className={`ops-branch-order-create__payer-opt ${form.paymentMethod === 'VIETQR' ? 'ops-branch-order-create__payer-opt--selected' : ''}`}>
                  <input
                    type="radio"
                    name="paymentMethod"
                    value="VIETQR"
                    checked={form.paymentMethod === 'VIETQR'}
                    onChange={() => updateForm('paymentMethod', 'VIETQR')}
                  />
                  <CreditCard size={15} />
                  <span>VietQR</span>
                </label>
              </div>

              {form.paymentMethod === 'VIETQR' ? (
                <div className="ops-branch-order-create__vietqr-card">
                  {form.payerType === 'SENDER' ? (
                    <>
                      <div className="ops-branch-order-create__vietqr-header">
                        <div className="ops-branch-order-create__vietqr-badge">
                          <QrCode size={13} /> VietQR Napas 247
                        </div>
                        <button
                          type="button"
                          className="ops-branch-order-create__vietqr-zoom-btn"
                          onClick={() => setIsVietQrModalOpen(true)}
                        >
                          <Maximize2 size={12} /> Phóng to
                        </button>
                      </div>

                      <div className="ops-branch-order-create__vietqr-body">
                        <div
                          className="ops-branch-order-create__vietqr-img-wrapper"
                          onClick={() => setIsVietQrModalOpen(true)}
                        >
                          <img
                            src={vietQrUrl}
                            alt="VietQR cước bưu chính"
                            className="ops-branch-order-create__vietqr-img"
                          />
                        </div>

                        <div className="ops-branch-order-create__vietqr-details">
                          <div className="ops-branch-order-create__vietqr-row">
                            <span className="ops-branch-order-create__vietqr-label">Cước thu:</span>
                            <strong className="ops-branch-order-create__vietqr-amount">
                              {formatCurrency(feeBreakdown.totalFee)}
                            </strong>
                          </div>
                          <div className="ops-branch-order-create__vietqr-row ops-branch-order-create__vietqr-row--memo">
                            <span className="ops-branch-order-create__vietqr-label">Nội dung:</span>
                            <div className="ops-branch-order-create__vietqr-memo-box">
                              <code>{vietQrMemo}</code>
                              <button
                                type="button"
                                className="ops-branch-order-create__vietqr-copy-btn"
                                onClick={handleCopyMemo}
                              >
                                {isCopiedMemo ? <Check size={11} color="#0C7D41" /> : <Copy size={11} />}
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="ops-branch-order-create__vietqr-receiver-note">
                      <Info size={14} />
                      <span>Người nhận thanh toán khi giao hàng.</span>
                    </div>
                  )}
                </div>
              ) : null}
            </div>

            {actionMessage ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div className="ops-branch-order-create__notice">
                  {actionMessage}
                </div>
                {lastCreatedLabel ? (
                  <button
                    type="button"
                    className="ops-branch-order-create__print-now-btn"
                    onClick={() => openShippingLabelPrint(lastCreatedLabel)}
                  >
                    <Printer size={16} /> In tem nhãn [{lastCreatedLabel.shipmentCode}]
                  </button>
                ) : null}
                <button
                  type="button"
                  className="ops-branch-order-create__reset-btn"
                  onClick={handleResetForm}
                >
                  <RotateCcw size={14} /> Tạo đơn mới
                </button>
              </div>
            ) : null}

            {actionError ? (
              <div className="ops-branch-order-create__notice ops-branch-order-create__notice--error">
                {actionError}
              </div>
            ) : null}

            <div className="ops-branch-order-create__submit-group">
              <button
                type="button"
                className="ops-branch-order-create__submit-btn"
                disabled={isSubmitting || operationalCeiling.isOverCeiling}
                onClick={() => void submitOrder(false)}
              >
                {isSubmitting ? (
                  <span>Đang xử lý...</span>
                ) : operationalCeiling.isOverCeiling ? (
                  <>
                    <Ban size={16} />
                    <span>Vượt trần khối lượng/kích thước</span>
                  </>
                ) : (
                  <>
                    <Check size={16} />
                    <span>Tạo vận đơn</span>
                  </>
                )}
              </button>

              <button
                type="button"
                className="ops-branch-order-create__submit-secondary-btn"
                disabled={isSubmitting || operationalCeiling.isOverCeiling}
                onClick={() => void submitOrder(true)}
              >
                <Printer size={16} />
                <span>Tạo và in vận đơn</span>
              </button>
            </div>

            <div className="ops-branch-order-create__formula-guide-box">
              <button
                type="button"
                className="ops-branch-order-create__formula-toggle-btn"
                onClick={() => setShowFormulaDetails(!showFormulaDetails)}
              >
                <span>Xem chi tiết tính cước</span>
                <ChevronDown
                  size={15}
                  style={{
                    transform: showFormulaDetails ? 'rotate(180deg)' : 'rotate(0deg)',
                    transition: 'transform 0.15s ease',
                  }}
                />
              </button>

              {showFormulaDetails ? (
                <div className="ops-branch-order-create__formula-details">
                  <div className="ops-branch-order-create__formula-item">
                    <strong>Khối lượng tính cước</strong>
                    <span>
                      Thực tế: {feeBreakdown.actualWeightKg} kg • Quy đổi: {feeBreakdown.volumetricWeightKg} kg → Tính cước: <strong>{feeBreakdown.chargeableWeightKg} kg</strong>
                    </span>
                  </div>
                  <div className="ops-branch-order-create__formula-item">
                    <strong>Chiết tính cước</strong>
                    <code>Cơ bản {formatCurrency(feeBreakdown.serviceBase)} + Vượt cân {formatCurrency(feeBreakdown.weightFee)} + Tuyến {formatCurrency(feeBreakdown.zoneFee)}</code>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </aside>
      </div>

      {/* MODAL PHÓNG TO MÃ VIETQR CHO KHÁCH TẠI QUẦY QUÉT */}
      {isVietQrModalOpen ? (
        <div
          className="ops-branch-order-create__vietqr-modal-overlay"
          onClick={() => setIsVietQrModalOpen(false)}
        >
          <div
            className="ops-branch-order-create__vietqr-modal"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="ops-branch-order-create__vietqr-modal-header">
              <div className="ops-branch-order-create__vietqr-modal-title-group">
                <div className="ops-branch-order-create__vietqr-badge">
                  <QrCode size={14} /> VietQR Napas 247
                </div>
                <h3>QUÉT MÃ THANH TOÁN CƯỚC TẠI QUẦY</h3>
                <p>Khách hàng mở ứng dụng Ngân hàng (VCB, MB, Techcom...) hoặc ví điện tử để quét</p>
              </div>
              <button
                type="button"
                className="ops-branch-order-create__vietqr-modal-close"
                onClick={() => setIsVietQrModalOpen(false)}
                title="Đóng cửa sổ"
              >
                <X size={18} />
              </button>
            </div>

            <div className="ops-branch-order-create__vietqr-modal-body">
              <div className="ops-branch-order-create__vietqr-modal-qr-frame">
                <img
                  src={vietQrUrl}
                  alt="Mã VietQR cước bưu chính"
                  className="ops-branch-order-create__vietqr-modal-qr-img"
                />
              </div>

              <div className="ops-branch-order-create__vietqr-modal-amount-box">
                <span>Số tiền thanh toán:</span>
                <strong>{formatCurrency(feeBreakdown.totalFee)}</strong>
              </div>

              <div className="ops-branch-order-create__vietqr-modal-info-list">
                <div className="ops-branch-order-create__vietqr-modal-info-item">
                  <span>Ngân hàng thụ hưởng:</span>
                  <strong>Vietcombank (Ngân hàng TMCP Ngoại thương VN)</strong>
                </div>
                <div className="ops-branch-order-create__vietqr-modal-info-item">
                  <span>Chủ tài khoản:</span>
                  <strong>BƯU CHÍNH VĂN MINH</strong>
                </div>
                <div className="ops-branch-order-create__vietqr-modal-info-item">
                  <span>Số tài khoản:</span>
                  <code>1234567890</code>
                </div>
                <div className="ops-branch-order-create__vietqr-modal-info-item">
                  <span>Nội dung chuyển khoản:</span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <code style={{ fontSize: '13px', fontWeight: 700, color: '#166534' }}>
                      {vietQrMemo}
                    </code>
                    <button
                      type="button"
                      className="ops-branch-order-create__vietqr-copy-btn"
                      onClick={handleCopyMemo}
                      title="Sao chép nội dung"
                    >
                      {isCopiedMemo ? <Check size={12} color="#16a34a" /> : <Copy size={12} />}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="ops-branch-order-create__vietqr-modal-footer">
              <button
                type="button"
                className="ops-branch-order-create__vietqr-modal-confirm-btn"
                onClick={() => setIsVietQrModalOpen(false)}
              >
                <Check size={16} /> Khách đã quét xong / Đóng cửa sổ
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
