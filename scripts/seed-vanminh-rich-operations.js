/* eslint-disable no-console */
const { PrismaClient: MasterPrisma } = require('../services/masterdata-service/node_modules/@prisma/client');
const { PrismaClient: ShipmentPrisma } = require('../services/shipment-service/node_modules/@prisma/client');

const masterPrisma = new MasterPrisma({
  datasources: {
    db: { url: process.env.MASTERDATA_DATABASE_URL || 'postgresql://postgres:postgres@localhost:15432/masterdata_db' },
  },
});

const shipmentPrisma = new ShipmentPrisma({
  datasources: {
    db: { url: process.env.SHIPMENT_DATABASE_URL || 'postgresql://postgres:postgres@localhost:15432/shipment_db' },
  },
});

const SERVICES = [
  { code: 'STANDARD', label: 'Chuyển phát tiêu chuẩn', baseFee: 28000 },
  { code: 'EXPRESS', label: 'Hỏa tốc Văn Minh', baseFee: 58000 },
  { code: 'SAVING', label: 'Chuyển phát tiết kiệm', baseFee: 21000 },
  { code: 'BULK', label: 'Hàng lô / Tải nhanh', baseFee: 115000 },
  { code: 'COD_PRIORITY', label: 'Thu hộ COD ưu tiên', baseFee: 38000 },
];

const PAYMENT_METHODS = ['CASH', 'VIETQR', 'BANK_TRANSFER', 'MONTHLY_DEBT'];
const PAYERS = ['SENDER', 'RECEIVER'];
const COURIERS = [
  { id: '0938', name: 'Ngô Cảnh Đạt' },
  { id: '3092', name: 'Trần Thị Trinh' },
  { id: '2499', name: 'Nguyễn Anh Dũng' },
  { id: '1805', name: 'Lê Văn Hoàng' },
  { id: '2140', name: 'Phạm Minh Tuấn' },
  { id: '2788', name: 'Hoàng Thị Lan' },
];
const CUSTOMERS = [
  { name: 'Công ty TNHH Tâm Hữu Dũng', phone: '0988123401', platform: 'KH Hợp đồng' },
  { name: 'Shop Thời Trang Vinh City', phone: '0988123402', platform: 'App Văn Minh' },
  { name: 'Nhà thuốc Minh Châu Hà Tĩnh', phone: '0988123403', platform: 'Quầy Bưu cục' },
  { name: 'Điện máy Xanh Thanh Hóa', phone: '0988123404', platform: 'KH Hợp đồng' },
  { name: 'Đặc sản Miền Trung Oanh Lê', phone: '0988123405', platform: 'App Văn Minh' },
  { name: 'Phụ tùng Ô tô Đà Nẵng', phone: '0988123406', platform: 'Quầy Bưu cục' },
  { name: 'Cửa hàng Nông sản Quảng Bình', phone: '0988123407', platform: 'Web Khách hàng' },
  { name: 'Siêu thị Mẹ & Bé Ngọc Hồi', phone: '0988123408', platform: 'Quầy Bưu cục' },
];
const RECEIVERS = [
  'Nguyễn Văn Hùng', 'Trần Thị Mai', 'Lê Quốc Bảo', 'Phạm Thu Hà',
  'Đỗ Minh Quân', 'Võ Thị Ngọc', 'Hoàng Anh Tú', 'Bùi Thị Hạnh',
];
const NDR_REASONS = [
  'Khách hàng không nghe máy sau 3 lần gọi',
  'Sai địa chỉ / thiếu số nhà, hẻm',
  'Khách hẹn giao lại ngày hôm sau',
  'Khách từ chối nhận hàng do kiểm tra không đúng mẫu',
  'Bao bì rách nhẹ cần đối soát lại',
];

async function main() {
  const vmHubs = await masterPrisma.hub.findMany({
    where: { code: { startsWith: 'VM' }, isActive: true },
    orderBy: { code: 'asc' },
  });

  if (vmHubs.length < 10) {
    throw new Error(`Expected >= 10 VM hubs, found ${vmHubs.length}. Run upsert-vanminh-real-hubs.js first.`);
  }

  // Focus on 24 major active hubs for vivid multi-hub density
  const priorityNames = [
    'BC NGỌC HỒI', 'BC ĐÀ NẴNG', 'BC QUẢNG BÌNH', 'BC VINH', 'BC HÀ TĨNH',
    'BC THANH HÓA', 'BC CỬA LÒ', 'TTKT HÀ NỘI', 'BC BẾN XE PHÍA ĐÔNG',
    'BC DIỄN CHÂU', 'BC CẦU GIẤY', 'BC HOÀNG MAI',
  ];
  const prioritized = [
    ...vmHubs.filter((h) => priorityNames.some((n) => h.name.toUpperCase().includes(n))),
    ...vmHubs.filter((h) => !priorityNames.some((n) => h.name.toUpperCase().includes(n))),
  ].slice(0, 24);

  const now = Date.now();
  const statusPool = [
    'DELIVERED', 'DELIVERED', 'DELIVERED', 'DELIVERED',
    'IN_TRANSIT', 'IN_TRANSIT',
    'SCAN_INBOUND', 'SCAN_INBOUND',
    'TASK_ASSIGNED', 'TASK_ASSIGNED',
    'CREATED',
    'PICKUP_COMPLETED',
    'NDR_CREATED', 'NDR_CREATED',
    'DELIVERY_FAILED',
    'RETURN_STARTED',
  ];

  const createdNdrShipments = [];

  for (let idx = 1; idx <= 120; idx += 1) {
    const code = `VMCPN202612${String(idx).padStart(4, '0')}`;
    const originHub = prioritized[(idx - 1) % prioritized.length];
    const destHub = prioritized[(idx + 5) % prioritized.length];
    const service = SERVICES[idx % SERVICES.length];
    const customer = CUSTOMERS[idx % CUSTOMERS.length];
    const receiverName = RECEIVERS[(idx * 3) % RECEIVERS.length];
    const courier = COURIERS[idx % COURIERS.length];
    const paymentMethod = PAYMENT_METHODS[idx % PAYMENT_METHODS.length];
    const payerType = PAYERS[idx % PAYERS.length];

    let status = statusPool[idx % statusPool.length];
    // Guarantee realistic overdue inventory & 0đ anomalies for executive alerts
    const isZeroFeeAnomaly = idx === 17 || idx === 53 || idx === 99;
    const isOverdueInventory = idx >= 81 && idx <= 94;
    if (isOverdueInventory) {
      status = idx % 2 === 0 ? 'SCAN_INBOUND' : 'CREATED';
    }

    const daysAgo = isOverdueInventory ? 3 + (idx % 4) : idx % 10;
    const createdAt = new Date(now - daysAgo * 24 * 3600 * 1000 - (idx % 12) * 3600 * 1000);
    const updatedAt = new Date(createdAt.getTime() + (status === 'DELIVERED' ? 18 : 6) * 3600 * 1000);

    const weightKg = Number((0.5 + (idx % 18) * 0.8).toFixed(1));
    const shippingFee = isZeroFeeAnomaly ? 0 : Math.round(service.baseFee + weightKg * 4500);
    const codAmount = service.code === 'COD_PRIORITY' || idx % 3 !== 0 ? ((idx % 15) + 1) * 180000 : 0;
    const currentLocation =
      status === 'DELIVERED' || status === 'TASK_ASSIGNED' || status === 'NDR_CREATED' || status === 'DELIVERY_FAILED'
        ? destHub.code
        : originHub.code;

    const receiverPhone = `091${String(3000000 + idx * 17).slice(0, 7)}`;
    const ndrReason = status === 'NDR_CREATED' || status === 'DELIVERY_FAILED' ? NDR_REASONS[idx % NDR_REASONS.length] : null;

    const metadata = {
      shipmentCode: code,
      serviceType: service.code,
      serviceName: service.label,
      platform: customer.platform,
      paymentMethod,
      payerType,
      weightKg,
      shippingFee,
      codAmount,
      codCollected: status === 'DELIVERED' ? codAmount : 0,
      senderName: customer.name,
      senderPhone: customer.phone,
      senderAddress: `${originHub.name}, ${originHub.district || ''}`,
      receiverName,
      receiverPhone,
      receiverAddress: `Số ${12 + idx} Đường Trần Phú, ${destHub.name}`,
      originHubCode: originHub.code,
      originHubName: originHub.name,
      receiverHubCode: destHub.code,
      receiverHubName: destHub.name,
      destinationHubCode: destHub.code,
      currentLocation,
      currentStatus: status,
      assignedCourierId: courier.id,
      assignedCourierName: courier.name,
      ndrReason,
      sender: { name: customer.name, phone: customer.phone, hubCode: originHub.code },
      receiver: { name: receiverName, phone: receiverPhone, hubCode: destHub.code },
      isOverdueSla: isOverdueInventory,
      isZeroFee: isZeroFeeAnomaly,
    };

    await shipmentPrisma.shipment.upsert({
      where: { code },
      create: {
        code,
        currentStatus: status,
        createdByUserId: '0901000001',
        createdByType: 'OPS_STAFF',
        receiverPhone,
        metadata,
        createdAt,
        updatedAt,
      },
      update: {
        currentStatus: status,
        receiverPhone,
        metadata,
        createdAt,
        updatedAt,
      },
    });

    if (status === 'NDR_CREATED' || status === 'DELIVERY_FAILED') {
      createdNdrShipments.push({ code, originHub, destHub, customer, weightKg, codAmount, ndrReason });
    }
  }

  // Seed InvestigationCases, CompensationClaims & CskhTickets linked to real VM NDR shipments
  const invTarget = createdNdrShipments.slice(0, 8);
  for (let i = 0; i < invTarget.length; i += 1) {
    const item = invTarget[i];
    const invCode = `INV-VM-2026-${String(i + 1).padStart(3, '0')}`;
    await shipmentPrisma.investigationCase.upsert({
      where: { investigationCode: invCode },
      create: {
        investigationCode: invCode,
        shipmentCode: item.code,
        customerName: item.customer.name,
        customerPhone: item.customer.phone,
        originHubCode: item.originHub.code,
        originHubName: item.originHub.name,
        destinationHubCode: item.destHub.code,
        destinationHubName: item.destHub.name,
        declaredValue: item.codAmount || 1500000,
        declaredWeightKg: item.weightKg,
        packageDescription: 'Hàng thương mại / phụ kiện đóng gói tiêu chuẩn',
        status: i < 4 ? 'IN_HEARING' : i < 6 ? 'ESCALATED_TO_CLAIM' : 'RESOLVED_FOUND',
        priority: i < 2 ? 'CRITICAL' : i < 5 ? 'HIGH' : 'NORMAL',
        breakPointType: i % 2 === 0 ? 'MISROUTED_SORTING' : 'LAST_MILE_UNACCOUNTED',
        suspectPartyType: i % 2 === 0 ? 'TRANSIT_HUB' : 'DELIVERY_HUB',
        suspectPartyCode: item.destHub.code,
        suspectPartyName: item.destHub.name,
        confidenceScorePercent: 78 + (i * 3) % 20,
        suggestedRootCause: i % 2 === 0 ? 'WAREHOUSE_INVENTORY_LOSS' : 'COURIER_TRANSIT_DROP',
        suggestedCompensationAmount: Math.round((item.codAmount || 1000000) * 0.5),
        breakPointDescription: item.ndrReason || 'Chưa xác định vị trí quét nhập kho tiếp theo',
      },
      update: {
        originHubCode: item.originHub.code,
        originHubName: item.originHub.name,
        destinationHubCode: item.destHub.code,
        destinationHubName: item.destHub.name,
      },
    });

    if (i < 5) {
      const claimCode = `CLM-VM-2026-${String(i + 1).padStart(3, '0')}`;
      await shipmentPrisma.compensationClaim.upsert({
        where: { claimCode },
        create: {
          claimCode,
          shipmentCode: item.code,
          customerName: item.customer.name,
          customerPhone: item.customer.phone,
          originHubCode: item.originHub.code,
          destinationHubCode: item.destHub.code,
          incidentType: i % 2 === 0 ? 'DAMAGED' : 'LOST_IN_TRANSIT',
          reportedBy: 'butnc.bxpd',
          declaredValue: item.codAmount || 1200000,
          codAmount: item.codAmount,
          claimRequestedAmount: Math.round((item.codAmount || 1200000) * 0.8),
          approvedCompensationAmount: i < 2 ? Math.round((item.codAmount || 1200000) * 0.6) : 0,
          status: i < 2 ? 'APPROVED_COMPENSATION' : 'PENDING_INSPECTION',
          responsibleParty: 'DELIVERY_HUB',
          responsibleEntityCode: item.destHub.code,
          responsibleEntityName: item.destHub.name,
          liabilityRatioPercent: 100,
          rootCause: 'ROUGH_HANDLING_STACKING',
          declaredWeightKg: item.weightKg,
          packageDescription: 'Kiện hàng tiêu chuẩn Văn Minh',
          damageDescription: item.ndrReason || 'Móp méo bao bì khi trung chuyển',
        },
        update: {
          responsibleEntityCode: item.destHub.code,
          responsibleEntityName: item.destHub.name,
        },
      });
    }

    if (i < 6) {
      const ticketCode = `CSKH-VM-2026-${String(i + 1).padStart(3, '0')}`;
      await shipmentPrisma.cskhTicket.upsert({
        where: { ticketCode },
        create: {
          ticketCode,
          shipmentCode: item.code,
          customerName: item.customer.name,
          customerPhone: item.customer.phone,
          source: 'HOTLINE_1900',
          category: i % 2 === 0 ? 'DELIVERY_DELAY' : 'COD_RECONCILIATION',
          priority: i < 2 ? 'P1_URGENT' : 'P2_HIGH',
          status: i < 3 ? 'IN_PROGRESS' : 'NEW',
          title: `Hỗ trợ xử lý sự cố đơn ${item.code}`,
          description: item.ndrReason || 'Khách hàng yêu cầu kiểm tra tiến độ giao hàng',
          assignedHubCode: item.destHub.code,
          assignedHubName: item.destHub.name,
          isOverdue: i === 0,
        },
        update: {
          assignedHubCode: item.destHub.code,
          assignedHubName: item.destHub.name,
        },
      });
    }
  }

  const totalShipments = await shipmentPrisma.shipment.count();
  console.log(`Seeded 120 VMCPN shipments + ${invTarget.length} investigations + 5 claims + 6 CSKH tickets. Total shipments in DB: ${totalShipments}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await masterPrisma.$disconnect();
    await shipmentPrisma.$disconnect();
  });
