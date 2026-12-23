/* eslint-disable no-console */
const fs = require('fs');
const path = require('path');

const { PrismaClient } = require('../services/masterdata-service/node_modules/@prisma/client');

const prisma = new PrismaClient({
  datasources: {
    db: {
      url: process.env.MASTERDATA_DATABASE_URL || 'postgresql://postgres:postgres@localhost:15432/masterdata_db',
    },
  },
});

const AREA_META = {
  C51: { province: 'Thành phố Hà Nội', parentCode: '001N001', parentName: 'Hub miền Bắc', zoneCode: 'NORTH', lat: 21.0285, lng: 105.8542 },
  C52: { province: 'Tỉnh Nghệ An', parentCode: '002C001', parentName: 'Hub miền Trung', zoneCode: 'CENTRAL', lat: 19.0125, lng: 105.4892 },
  C53: { province: 'Tỉnh Hà Tĩnh', parentCode: '002C001', parentName: 'Hub miền Trung', zoneCode: 'CENTRAL', lat: 18.3559, lng: 105.8877 },
  C54: { province: 'Tỉnh Nghệ An', parentCode: '002C001', parentName: 'Hub miền Trung', zoneCode: 'CENTRAL', lat: 18.6796, lng: 105.6813 },
  C55: { province: 'Tỉnh Nghệ An', parentCode: '002C001', parentName: 'Hub miền Trung', zoneCode: 'CENTRAL', lat: 18.8076, lng: 105.7189 },
  C57: { province: 'Tỉnh Thanh Hóa', parentCode: '001N001', parentName: 'Hub miền Bắc', zoneCode: 'NORTH', lat: 19.8067, lng: 105.7852 },
  C85: { province: 'Thành phố Đà Nẵng', parentCode: '002C001', parentName: 'Hub miền Trung', zoneCode: 'CENTRAL', lat: 16.0544, lng: 108.2022 },
  C93: { province: 'Tỉnh Quảng Trị', parentCode: '002C001', parentName: 'Hub miền Trung', zoneCode: 'CENTRAL', lat: 17.4689, lng: 106.6223 },
};

function normalizeVi(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/^(bc|buu cuc|dai ly|dtg|dgh|diem gui hang)\s+/i, '')
    .replace(/[^a-z0-9]+/gi, ' ')
    .trim()
    .toLowerCase();
}

async function main() {
  const rawPath = path.join(__dirname, '../infra/dev/seed/vanminh-real-data.json');
  const detailPath = path.join(__dirname, '../infra/dev/seed/vanminh-buucuc-details.json');

  const raw = JSON.parse(fs.readFileSync(rawPath, 'utf8'));
  const details = fs.existsSync(detailPath) ? JSON.parse(fs.readFileSync(detailPath, 'utf8')) : [];
  const detailByNorm = new Map();
  for (const d of details) {
    detailByNorm.set(normalizeVi(d.name), d);
  }

  // 1. Rebrand HQ hub 000HQ001 & regional hubs safely (keeping codes intact for auth_db & shipment_db)
  await prisma.hub.updateMany({
    where: { code: '000HQ001' },
    data: {
      name: 'Trụ sở Điều hành Bưu Chính Văn Minh',
      address: JSON.stringify({
        province: 'Thành phố Hà Nội',
        provinceCode: '1',
        district: 'Quận Cầu Giấy',
        ward: 'Phường Yên Hòa',
        addressLine: 'Tòa nhà Văn Minh, Hà Nội',
        phone: '1900 6762',
        contactName: 'Ban Điều hành Bưu Chính Văn Minh',
        type: 'TRANSIT_HUB',
        description: 'Trụ sở chính điều hành toàn mạng lưới Bưu Chính Văn Minh.',
      }),
    },
  });

  const nonVmHubs = await prisma.hub.findMany({
    where: {
      code: {
        in: ['001N001', '002C001', '003S001', '07901W001', '00101W001', '00102W001', '00103W001', '00104W001', '04801W001', '07903W001', '07913W001'],
      },
    },
  });
  for (const h of nonVmHubs) {
    let parsed = {};
    try {
      parsed = JSON.parse(h.address || '{}');
    } catch {
      parsed = {};
    }
    const cleanDesc = String(parsed.description || '').replace(/NEXUS/gi, 'Bưu Chính Văn Minh');
    const cleanAddr = String(parsed.addressLine || h.address || '').replace(/NEXUS Tower,?\s*/gi, '');
    const cleanContact = String(parsed.contactName || `Quản lý ${h.name}`).replace(/NEXUS/gi, 'Bưu Chính Văn Minh');
    const serialized = JSON.stringify({
      ...parsed,
      addressLine: cleanAddr,
      phone: parsed.phone === '19006868' || !parsed.phone ? '1900 6762' : parsed.phone,
      contactName: cleanContact,
      description: cleanDesc || `Bưu cục trực thuộc mạng lưới Bưu Chính Văn Minh (${h.name}).`,
    }).replace(/NEXUS/gi, 'Bưu Chính Văn Minh');
    await prisma.hub.update({
      where: { code: h.code },
      data: { address: serialized },
    });
  }

  // 2. Delete only unreferenced sample L3 hubs so existing shipments never break
  const unreferencedSampleCodes = ['07901W002', '07905W001', '07912W001', '04801W002', '04802W001'];
  const deleted = await prisma.hub.deleteMany({
    where: { code: { in: unreferencedSampleCodes } },
  });

  // 3. Upsert all 88 real Văn Minh hubs with detailed addresses & phones
  const vmCompany = (raw.agencies || []).find((n) => n.id === 'C56');
  const areas = vmCompany?.children || [];

  let upserted = 0;
  let matchedDetails = 0;
  for (const area of areas) {
    const meta = AREA_META[area.id] || {
      province: 'Việt Nam',
      parentCode: '000HQ001',
      parentName: 'Trụ sở Điều hành Bưu Chính Văn Minh',
      zoneCode: 'CENTRAL',
      lat: 18.6796,
      lng: 105.6813,
    };

    const children = area.children || [];
    for (let i = 0; i < children.length; i += 1) {
      const node = children[i];
      const cleanName = String(node.text || '').replace(/\u00a0/g, ' ').trim();
      const hubCode = `VM${String(node.id).padStart(3, '0')}`;
      const matched = detailByNorm.get(normalizeVi(cleanName));
      if (matched) matchedDetails += 1;

      const offsetLat = ((i % 7) - 3) * 0.012;
      const offsetLng = ((Math.floor(i / 7) % 7) - 3) * 0.012;

      const addressPayload = JSON.stringify({
        province: meta.province,
        district: area.text.trim(),
        ward: cleanName,
        addressLine: matched?.address || `${cleanName}, ${area.text.trim()}, ${meta.province}`,
        phone: matched?.phone || '1900 6762',
        contactName: `Trưởng bưu cục ${cleanName}`,
        type: cleanName.startsWith('TTKT') ? 'SORTING_CENTER' : 'BRANCH',
        description: `Bưu cục chính thức Bưu Chính Văn Minh (${area.text.trim()})`,
        parentHubCode: meta.parentCode,
        parentHubName: meta.parentName,
      });

      await prisma.hub.upsert({
        where: { code: hubCode },
        create: {
          code: hubCode,
          name: cleanName,
          level: 3,
          parentCode: meta.parentCode,
          zoneCode: meta.zoneCode,
          address: addressPayload,
          district: meta.province,
          ward: cleanName,
          coverageRadiusKm: 15,
          latitude: Number((meta.lat + offsetLat).toFixed(6)),
          longitude: Number((meta.lng + offsetLng).toFixed(6)),
          isActive: true,
        },
        update: {
          name: cleanName,
          parentCode: meta.parentCode,
          zoneCode: meta.zoneCode,
          address: addressPayload,
          district: meta.province,
          ward: cleanName,
          isActive: true,
        },
      });
      upserted += 1;
    }
  }

  const totalHubs = await prisma.hub.count();
  console.log(`Deleted ${deleted.count} unreferenced sample hubs.`);
  console.log(`Upserted ${upserted} real Van Minh hubs (${matchedDetails} matched exact street address & phone). Total hubs: ${totalHubs}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
