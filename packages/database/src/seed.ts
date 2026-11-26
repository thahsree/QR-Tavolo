import * as fs from 'fs';
import * as path from 'path';
import { PrismaClient } from '@prisma/client';
import { UserRole, SessionStatus, OrderStatus } from '@tavolo/shared-types';
import * as crypto from 'crypto';

for (const envPath of [
  path.resolve(process.cwd(), '.env'),
  path.resolve(process.cwd(), '../../.env'),
]) {
  if (fs.existsSync(envPath)) {
    const content = fs.readFileSync(envPath, 'utf8');
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const idx = line.indexOf('=');
      if (idx === -1) continue;
      const k = line.slice(0, idx).trim();
      let v = line.slice(idx + 1).trim();
      if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
        v = v.slice(1, -1);
      }
      if (k && process.env[k] === undefined) process.env[k] = v;
    }
  }
}

const prisma = new PrismaClient();

async function ensureCategory(restaurantId: string, name: string, sortOrder: number) {
  const existing = await prisma.menuCategory.findFirst({
    where: { restaurantId, name },
  });
  if (existing) return existing;
  return prisma.menuCategory.create({
    data: { restaurantId, name, sortOrder },
  });
}

async function ensureMenuItem(
  restaurantId: string,
  categoryId: string,
  data: {
    name: string;
    description: string;
    basePricePaise: bigint;
    isVeg: boolean;
    isAvailable: boolean;
    variants?: Array<{ name: string; priceDeltaPaise: bigint; isDefault?: boolean }>;
  },
) {
  const existing = await prisma.menuItem.findFirst({
    where: { restaurantId, categoryId, name: data.name },
  });
  if (existing) return existing;
  return prisma.menuItem.create({
    data: {
      restaurantId,
      categoryId,
      name: data.name,
      description: data.description,
      basePricePaise: data.basePricePaise,
      isVeg: data.isVeg,
      isAvailable: data.isAvailable,
      ...(data.variants ? { variants: { create: data.variants } } : {}),
    },
  });
}

async function main() {
  console.log('Seeding QR Tavolo database...');

  // 1. Create Restaurant
  const restaurant = await prisma.restaurant.upsert({
    where: { slug: 'wharf' },
    update: {},
    create: {
      name: "The Fisherman's Wharf",
      slug: 'wharf',
      brandPrimaryColor: '#E11D23',
      taxGstPercentage: 5.0,
      serviceChargePercentage: 0.0,
      currency: 'INR',
    },
  });

  console.log(`Created Restaurant: ${restaurant.name} (${restaurant.id})`);

  // 2. Create Users
  const usersData = [
    { name: 'Sameer Vernekar', phone: '+919820000001', role: UserRole.OWNER, pinHash: '1234' },
    { name: 'Vikram Joshi', phone: '+919820000002', role: UserRole.SECONDARY_ADMIN, pinHash: '5678' },
    { name: 'Ramesh Kumar', phone: '+919820000003', role: UserRole.BILLER, pinHash: '8492' },
    { name: 'Chef Antonio', phone: '+919820000004', role: UserRole.KITCHEN, pinHash: '0000' },
  ];

  for (const u of usersData) {
    await prisma.user.upsert({
      where: {
        phone: u.phone,
      },
      update: {},
      create: {
        restaurantId: restaurant.id,
        name: u.name,
        phone: u.phone,
        role: u.role,
        pinHash: u.pinHash,
      },
    });
  }

  // 3. Create Tables & Hotel Rooms
  const tables = [];
  for (let i = 1; i <= 7; i++) {
    const tableNum = i < 10 ? `0${i}` : `${i}`;
    const salt = crypto.randomBytes(16).toString('hex');
    const table = await prisma.table.upsert({
      where: {
        restaurantId_tableNumber: {
          restaurantId: restaurant.id,
          tableNumber: tableNum,
        },
      },
      update: {},
      create: {
        restaurantId: restaurant.id,
        type: 'TABLE',
        tableNumber: tableNum,
        sectionName: i <= 4 ? 'Main Dining' : 'Patio',
        capacity: i === 5 || i === 7 ? 6 : i === 2 || i === 4 ? 2 : 4,
        qrSecretSalt: salt,
        qrVersion: 1,
      },
    });
    tables.push(table);
  }

  const roomsData = [
    { tableNumber: '101', floorNumber: '1', sectionName: 'Floor 1' },
    { tableNumber: '102', floorNumber: '1', sectionName: 'Floor 1' },
    { tableNumber: '202', floorNumber: '2', sectionName: 'Floor 2' },
  ];

  for (const r of roomsData) {
    const salt = crypto.randomBytes(16).toString('hex');
    const room = await prisma.table.upsert({
      where: {
        restaurantId_tableNumber: {
          restaurantId: restaurant.id,
          tableNumber: r.tableNumber,
        },
      },
      update: {},
      create: {
        restaurantId: restaurant.id,
        type: 'ROOM',
        tableNumber: r.tableNumber,
        sectionName: r.sectionName,
        floorNumber: r.floorNumber,
        capacity: 2,
        qrSecretSalt: salt,
        qrVersion: 1,
      },
    });
    tables.push(room);
  }

  console.log(`Seeded ${tables.length} tables & rooms`);

  // 4. Create Menu Categories & Items (idempotent)
  const catStarters = await ensureCategory(restaurant.id, 'Starters', 1);
  const catMains = await ensureCategory(restaurant.id, 'Main Courses', 2);
  const catBreads = await ensureCategory(restaurant.id, 'Breads', 3);
  const catDesserts = await ensureCategory(restaurant.id, 'Desserts', 4);
  const catDrinks = await ensureCategory(restaurant.id, 'Beverages', 5);

  const item1 = await ensureMenuItem(restaurant.id, catStarters.id, {
    name: 'Chicken Ghee Roast',
    description: 'Slow-roasted tender chicken with Kundapur red chilies and clarified butter.',
    basePricePaise: BigInt(38000),
    isVeg: false,
    isAvailable: true,
    variants: [
      { name: 'Regular Portion', priceDeltaPaise: BigInt(0), isDefault: true },
      { name: 'Full (Serves 2-3)', priceDeltaPaise: BigInt(18000) },
    ],
  });

  await ensureMenuItem(restaurant.id, catStarters.id, {
    name: 'Paneer Tikka Angare',
    description: 'Charcoal-grilled cottage cheese marinated in hung curd, ginger & smoked cloves.',
    basePricePaise: BigInt(32000),
    isVeg: true,
    isAvailable: true,
  });

  await ensureMenuItem(restaurant.id, catStarters.id, {
    name: 'Sabudana Vada',
    description: 'Crispy Maharashtrian tapioca pearl fritters served with peanut chutney.',
    basePricePaise: BigInt(5000),
    isVeg: true,
    isAvailable: true,
  });

  await ensureMenuItem(restaurant.id, catMains.id, {
    name: 'Goan Fish Curry',
    description: 'Kingfish simmered in authentic coconut, kokum and red chili paste.',
    basePricePaise: BigInt(46000),
    isVeg: false,
    isAvailable: true,
  });

  await ensureMenuItem(restaurant.id, catMains.id, {
    name: 'Dal Makhani Special',
    description: 'Black lentils slow cooked overnight on charcoal with butter and cream.',
    basePricePaise: BigInt(29000),
    isVeg: true,
    isAvailable: true,
  });

  await ensureMenuItem(restaurant.id, catBreads.id, {
    name: 'Garlic Butter Naan',
    description: 'Crisp tandoor baked leavened bread brushed with fresh garlic and butter.',
    basePricePaise: BigInt(8000),
    isVeg: true,
    isAvailable: true,
  });

  await ensureMenuItem(restaurant.id, catDesserts.id, {
    name: 'Gulab Jamun',
    description: 'Warm khoya dumplings soaked in cardamom rose syrup.',
    basePricePaise: BigInt(9000),
    isVeg: true,
    isAvailable: true,
  });

  await ensureMenuItem(restaurant.id, catDrinks.id, {
    name: 'Fresh Lime Soda',
    description: 'Refreshing soda with freshly squeezed lime and fresh mint (Sweet/Salted).',
    basePricePaise: BigInt(9000),
    isVeg: true,
    isAvailable: true,
  });

  // 5. Create an Active Session on Table 04 if none exists
  const table4 = tables[3]; // Table 04
  const existingSession = await prisma.tableSession.findFirst({
    where: {
      restaurantId: restaurant.id,
      tableId: table4.id,
      status: { in: [SessionStatus.OPEN, SessionStatus.BILL_REQUESTED] },
    },
  });

  if (!existingSession) {
    const session = await prisma.tableSession.create({
      data: {
        restaurantId: restaurant.id,
        tableId: table4.id,
        status: SessionStatus.OPEN,
        guestCount: 2,
        totalAmountPaise: BigInt(39900),
      },
    });

    const order = await prisma.order.create({
      data: {
        restaurantId: restaurant.id,
        sessionId: session.id,
        tableId: table4.id,
        idempotencyKey: `init-order-table-04`,
        status: OrderStatus.PREPARING,
        subtotalPaise: BigInt(38000),
        taxPaise: BigInt(1900),
        totalPaise: BigInt(39900),
        items: {
          create: [
            {
              menuItemId: item1.id,
              itemNameSnapshot: 'Chicken Ghee Roast (Regular)',
              unitPricePaise: BigInt(38000),
              quantity: 1,
              specialNotes: 'Medium Spicy, keep gravy separate',
              status: OrderStatus.PREPARING,
            },
          ],
        },
      },
    });
    console.log(`Created sample order on Table 04 (Order: ${order.id})`);
  }

  console.log('Seeding finished successfully!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
