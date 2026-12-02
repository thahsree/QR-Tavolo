import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as crypto from 'crypto';
import { PrismaService } from '../common/prisma.service';
import { RedisService } from '../common/redis.service';
import { UserRole } from '@tavolo/shared-types';

@Injectable()
export class PlatformAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly jwtService: JwtService,
  ) {}

  private async writeAudit(
    restaurantId: string,
    userId: string | undefined,
    action: string,
    entity: string,
    beforeState?: any,
    afterState?: any,
  ) {
    try {
      await this.prisma.auditLog.create({
        data: {
          restaurantId,
          userId: userId || null,
          action,
          entity,
          beforeState: beforeState ?? undefined,
          afterState: afterState ?? undefined,
        },
      });
    } catch {
      // Non-blocking audit log write
    }
  }

  async getOverview() {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const sevenDaysFromNow = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const [
      restaurants,
      subscriptions,
      ordersAgg,
      orders30dAgg,
      invoices,
      campaigns,
      recentAuditLogs,
    ] = await Promise.all([
      this.prisma.restaurant.findMany({
        select: { id: true, name: true, slug: true, isActive: true, currency: true, createdAt: true },
      }),
      this.prisma.tenantSubscription.findMany({
        include: { plan: true },
      }),
      this.prisma.order.aggregate({
        where: { status: { notIn: ['CANCELLED', 'REJECTED'] } },
        _sum: { totalPaise: true },
        _count: { id: true },
      }),
      this.prisma.order.aggregate({
        where: {
          status: { notIn: ['CANCELLED', 'REJECTED'] },
          placedAt: { gte: thirtyDaysAgo },
        },
        _sum: { totalPaise: true },
        _count: { id: true },
      }),
      this.prisma.saasInvoice.findMany({
        orderBy: { issuedAt: 'desc' },
        take: 20,
        include: { restaurant: { select: { name: true, slug: true } } },
      }),
      this.prisma.whatsappCampaign.findMany({
        orderBy: { createdAt: 'desc' },
        take: 10,
      }),
      this.prisma.auditLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 12,
        include: {
          restaurant: { select: { name: true, slug: true } },
          user: { select: { name: true, role: true } },
        },
      }),
    ]);

    let mrrInrPaise = 0;
    let mrrUsdCents = 0;
    let activeCount = 0;
    let trialCount = 0;
    let expiringTrialsCount = 0;
    let pastDueCount = 0;
    let suspendedCount = 0;

    for (const s of subscriptions) {
      if (s.status === 'ACTIVE') activeCount++;
      else if (s.status === 'TRIALING') {
        trialCount++;
        if (s.trialEndsAt && s.trialEndsAt <= sevenDaysFromNow) {
          expiringTrialsCount++;
        }
      } else if (s.status === 'PAST_DUE') pastDueCount++;
      else if (s.status === 'SUSPENDED' || s.status === 'CANCELED') suspendedCount++;

      if (s.status === 'ACTIVE' || s.status === 'PAST_DUE') {
        if (s.currency === 'INR') {
          mrrInrPaise +=
            s.billingCycle === 'ANNUAL'
              ? Math.round(Number(s.plan.annualPriceInrPaise) / 12)
              : Number(s.plan.monthlyPriceInrPaise);
        } else {
          mrrUsdCents +=
            s.billingCycle === 'ANNUAL'
              ? Math.round(s.plan.annualPriceUsdCents / 12)
              : s.plan.monthlyPriceUsdCents;
        }
      }
    }

    const totalSubs = subscriptions.length || 1;
    const paidBase = activeCount + pastDueCount;
    const arpuInr = paidBase > 0 ? Math.round(mrrInrPaise / 100 / paidBase) : 0;
    const trialConversionPercent =
      activeCount + trialCount > 0
        ? Math.round((activeCount / (activeCount + trialCount)) * 100)
        : 0;
    const churnPercent = Number(((suspendedCount / totalSubs) * 100).toFixed(1));
    const nrrPercent = Number(Math.max(0, 100 - churnPercent + (activeCount > 0 ? 4.5 : 0)).toFixed(1));

    const totalWaSent = campaigns.reduce((sum, c) => sum + c.sentCount, 0);
    const totalWaRead = campaigns.reduce((sum, c) => sum + c.readCount, 0);

    return {
      kpis: {
        totalTenants: restaurants.length,
        activeTenants: restaurants.filter((r) => r.isActive).length,
        paidSubscriptions: activeCount,
        trialSubscriptions: trialCount,
        expiringTrialsCount,
        pastDueSubscriptions: pastDueCount,
        suspendedSubscriptions: suspendedCount,
        mrrInr: Math.round(mrrInrPaise / 100),
        arrInr: Math.round((mrrInrPaise * 12) / 100),
        mrrUsd: Number((mrrUsdCents / 100).toFixed(2)),
        arpuInr,
        trialConversionPercent,
        churnPercent,
        nrrPercent,
        gmvInr: Math.round(Number(ordersAgg._sum.totalPaise || 0) / 100),
        gmv30dInr: Math.round(Number(orders30dAgg._sum.totalPaise || 0) / 100),
        totalOrdersProcessed: ordersAgg._count.id,
        whatsappMessagesSent: totalWaSent,
        whatsappReadRatePercent:
          totalWaSent > 0 ? Math.round((totalWaRead / totalWaSent) * 100) : 0,
      },
      recentInvoices: invoices.map((inv) => ({
        ...inv,
        subtotalMinor: Number(inv.subtotalMinor),
        taxAmountMinor: Number(inv.taxAmountMinor),
        totalMinor: Number(inv.totalMinor),
        taxRatePercent: Number(inv.taxRatePercent),
      })),
      recentAuditLogs,
    };
  }

  async listTenants(search?: string, status?: string, moduleType?: string) {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

    const restaurants = await this.prisma.restaurant.findMany({
      where: search?.trim()
        ? {
            OR: [
              { name: { contains: search.trim(), mode: 'insensitive' } },
              { slug: { contains: search.trim(), mode: 'insensitive' } },
              { contactPhone: { contains: search.trim() } },
            ],
          }
        : undefined,
      include: {
        subscription: { include: { plan: true } },
        featureFlags: true,
        tables: {
          where: { isActive: true },
          select: { id: true, type: true },
        },
        users: {
          where: { role: UserRole.OWNER },
          select: { id: true, name: true, phone: true },
          take: 1,
        },
        _count: {
          select: { tables: true, users: true, orders: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    const filtered = restaurants.filter((r) => {
      if (status) {
        const effStatus = r.subscription?.status || (r.isActive ? 'ACTIVE' : 'SUSPENDED');
        if (status === 'SUSPENDED') {
          if (r.isActive && effStatus !== 'SUSPENDED') return false;
        } else if (effStatus !== status) {
          return false;
        }
      }
      if (moduleType === 'WITH_ROOMS') {
        return r.tables.some((t) => t.type === 'ROOM') ||
          r.featureFlags.some((f) => f.featureKey === 'ROOMS_MODULE' && f.enabled);
      }
      if (moduleType === 'TABLE_ONLY') {
        return !r.tables.some((t) => t.type === 'ROOM');
      }
      return true;
    });

    return Promise.all(
      filtered.map(async (r) => {
        const [gmvAgg, gmv30dAgg, latestLedger] = await Promise.all([
          this.prisma.order.aggregate({
            where: {
              restaurantId: r.id,
              status: { notIn: ['CANCELLED', 'REJECTED'] },
            },
            _sum: { totalPaise: true },
          }),
          this.prisma.order.aggregate({
            where: {
              restaurantId: r.id,
              status: { notIn: ['CANCELLED', 'REJECTED'] },
              placedAt: { gte: thirtyDaysAgo },
            },
            _sum: { totalPaise: true },
            _count: { id: true },
          }),
          this.prisma.whatsappCreditLedger.findFirst({
            where: { restaurantId: r.id },
            orderBy: { createdAt: 'desc' },
          }),
        ]);

        const tableCount = r.tables.filter((t) => t.type !== 'ROOM').length;
        const roomCount = r.tables.filter((t) => t.type === 'ROOM').length;

        return {
          id: r.id,
          name: r.name,
          slug: r.slug,
          contactPhone: r.contactPhone,
          currency: r.currency,
          taxGstPercentage: Number(r.taxGstPercentage),
          isActive: r.isActive,
          createdAt: r.createdAt,
          owner: r.users[0] || null,
          counts: {
            ...r._count,
            tableCount,
            roomCount,
            orders30d: gmv30dAgg._count.id,
          },
          gmvInr: Math.round(Number(gmvAgg._sum.totalPaise || 0) / 100),
          gmv30dInr: Math.round(Number(gmv30dAgg._sum.totalPaise || 0) / 100),
          whatsappCredits: latestLedger?.balanceAfter ?? 0,
          subscription: r.subscription
            ? {
                id: r.subscription.id,
                status: r.subscription.status,
                billingCycle: r.subscription.billingCycle,
                currency: r.subscription.currency,
                trialEndsAt: r.subscription.trialEndsAt,
                currentPeriodEnd: r.subscription.currentPeriodEnd,
                planCode: r.subscription.plan.code,
                planName: r.subscription.plan.name,
              }
            : null,
          featureFlags: r.featureFlags.reduce<Record<string, boolean>>((acc, f) => {
            acc[f.featureKey] = f.enabled;
            return acc;
          }, {}),
        };
      }),
    );
  }

  async createTenant(
    body: {
      name: string;
      slug: string;
      ownerName: string;
      ownerPhone: string;
      contactPhone?: string;
      taxGstPercentage?: number;
      currency?: string;
      planCode?: string;
      billingCycle?: 'MONTHLY' | 'ANNUAL';
      enableRooms?: boolean;
      initialTablesCount?: number;
      initialRoomsCount?: number;
    },
    adminUserId?: string,
  ) {
    const cleanSlug = body.slug
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, '-');
    if (!body.name?.trim() || !cleanSlug || !body.ownerPhone?.trim()) {
      throw new BadRequestException('Restaurant name, slug, and owner phone are required.');
    }

    const existingSlug = await this.prisma.restaurant.findUnique({ where: { slug: cleanSlug } });
    if (existingSlug) {
      throw new BadRequestException(`Slug "${cleanSlug}" is already taken.`);
    }

    const existingUser = await this.prisma.user.findUnique({
      where: { phone: body.ownerPhone.trim() },
    });
    if (existingUser) {
      throw new BadRequestException(`Phone "${body.ownerPhone}" is already registered to another user.`);
    }

    const plan = await this.prisma.subscriptionPlan.findUnique({
      where: { code: body.planCode || 'GROWTH' },
    });
    if (!plan) {
      throw new NotFoundException('Subscription plan not found.');
    }

    const now = new Date();
    const trialEndsAt = new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000);
    const tablesCount = Math.min(50, Math.max(0, Number(body.initialTablesCount ?? 4)));
    const roomsCount = body.enableRooms
      ? Math.min(50, Math.max(0, Number(body.initialRoomsCount ?? 2)))
      : 0;

    const created = await this.prisma.$transaction(async (tx) => {
      const restaurant = await tx.restaurant.create({
        data: {
          name: body.name.trim(),
          slug: cleanSlug,
          contactPhone: (body.contactPhone || body.ownerPhone).trim(),
          taxGstPercentage: body.taxGstPercentage ?? 5.0,
          currency: body.currency || 'INR',
          isActive: true,
        },
      });

      const owner = await tx.user.create({
        data: {
          restaurantId: restaurant.id,
          name: body.ownerName?.trim() || 'Owner',
          phone: body.ownerPhone.trim(),
          role: UserRole.OWNER,
          isActive: true,
        },
      });

      const spaceCreates: any[] = [];
      for (let i = 1; i <= tablesCount; i++) {
        spaceCreates.push({
          restaurantId: restaurant.id,
          type: 'TABLE',
          tableNumber: i < 10 ? `0${i}` : `${i}`,
          sectionName: 'Main Dining',
          capacity: 4,
          qrSecretSalt: crypto.randomBytes(16).toString('hex'),
          qrVersion: 1,
        });
      }
      for (let i = 1; i <= roomsCount; i++) {
        spaceCreates.push({
          restaurantId: restaurant.id,
          type: 'ROOM',
          tableNumber: `10${i}`,
          sectionName: 'Guest Rooms',
          capacity: 2,
          floorNumber: '1',
          qrSecretSalt: crypto.randomBytes(16).toString('hex'),
          qrVersion: 1,
        });
      }
      if (spaceCreates.length > 0) {
        await tx.table.createMany({ data: spaceCreates });
      }

      await tx.tenantSubscription.create({
        data: {
          restaurantId: restaurant.id,
          planId: plan.id,
          status: 'TRIALING',
          billingCycle: body.billingCycle || 'MONTHLY',
          currency: body.currency || 'INR',
          trialEndsAt,
          currentPeriodStart: now,
          currentPeriodEnd: trialEndsAt,
          gatewayProvider: (body.currency || 'INR') === 'INR' ? 'RAZORPAY' : 'STRIPE',
        },
      });

      const defaultFlags = [
        { featureKey: 'ROOMS_MODULE', enabled: Boolean(body.enableRooms) },
        { featureKey: 'WHATSAPP_OTP', enabled: true },
        { featureKey: 'WHATSAPP_MARKETING', enabled: plan.code === 'ENTERPRISE' },
        { featureKey: 'KDS_DISPLAY', enabled: true },
      ];
      await tx.tenantFeatureFlag.createMany({
        data: defaultFlags.map((f) => ({ restaurantId: restaurant.id, ...f })),
      });

      await tx.whatsappCreditLedger.create({
        data: {
          restaurantId: restaurant.id,
          delta: plan.includedWhatsappCredits,
          balanceAfter: plan.includedWhatsappCredits,
          reason: `Initial ${plan.name} trial credits`,
        },
      });

      return { restaurant, owner, spacesCreated: spaceCreates.length };
    });

    await this.writeAudit(
      created.restaurant.id,
      adminUserId,
      'TENANT_CREATED',
      'Restaurant',
      null,
      {
        name: created.restaurant.name,
        slug: created.restaurant.slug,
        plan: plan.code,
        spacesCreated: created.spacesCreated,
      },
    );

    return created;
  }

  async updateTenantStatus(
    restaurantId: string,
    status: 'ACTIVE' | 'SUSPENDED' | 'TRIALING' | 'PAST_DUE',
    adminUserId?: string,
  ) {
    const restaurant = await this.prisma.restaurant.findUnique({
      where: { id: restaurantId },
      include: { subscription: true },
    });
    if (!restaurant) throw new NotFoundException('Restaurant not found');

    const isActive = status !== 'SUSPENDED';
    await this.prisma.$transaction(async (tx) => {
      await tx.restaurant.update({
        where: { id: restaurantId },
        data: { isActive },
      });
      if (restaurant.subscription) {
        await tx.tenantSubscription.update({
          where: { id: restaurant.subscription.id },
          data: { status },
        });
      }
    });

    await this.writeAudit(
      restaurantId,
      adminUserId,
      'TENANT_STATUS_UPDATED',
      'TenantSubscription',
      { isActive: restaurant.isActive, status: restaurant.subscription?.status },
      { isActive, status },
    );

    return { success: true, restaurantId, isActive, status };
  }

  async extendTenantTrial(restaurantId: string, days: number, adminUserId?: string) {
    const sub = await this.prisma.tenantSubscription.findUnique({
      where: { restaurantId },
    });
    if (!sub) throw new NotFoundException('Subscription not found for this tenant.');

    const baseDate =
      sub.trialEndsAt && sub.trialEndsAt > new Date() ? sub.trialEndsAt : new Date();
    const newTrialEnd = new Date(baseDate.getTime() + Math.max(1, days) * 24 * 60 * 60 * 1000);

    await this.prisma.tenantSubscription.update({
      where: { id: sub.id },
      data: {
        status: 'TRIALING',
        trialEndsAt: newTrialEnd,
        currentPeriodEnd: newTrialEnd,
      },
    });

    await this.writeAudit(
      restaurantId,
      adminUserId,
      'TRIAL_EXTENDED',
      'TenantSubscription',
      { trialEndsAt: sub.trialEndsAt },
      { trialEndsAt: newTrialEnd, daysAdded: days },
    );

    return { success: true, trialEndsAt: newTrialEnd };
  }

  async updateOwnerPhone(restaurantId: string, newPhone: string, adminUserId?: string) {
    const cleanPhone = newPhone.trim();
    if (!cleanPhone) throw new BadRequestException('Valid phone number is required.');

    const owner = await this.prisma.user.findFirst({
      where: { restaurantId, role: UserRole.OWNER },
    });
    if (!owner) throw new NotFoundException('Owner user not found.');

    const conflict = await this.prisma.user.findUnique({ where: { phone: cleanPhone } });
    if (conflict && conflict.id !== owner.id) {
      throw new BadRequestException('Phone number is already assigned to another user.');
    }

    await this.prisma.user.update({
      where: { id: owner.id },
      data: { phone: cleanPhone },
    });

    await this.writeAudit(
      restaurantId,
      adminUserId,
      'OWNER_PHONE_UPDATED',
      'User',
      { phone: owner.phone },
      { phone: cleanPhone },
    );

    return { success: true, ownerId: owner.id, phone: cleanPhone };
  }

  async adjustWhatsappCredits(
    restaurantId: string,
    delta: number,
    reason: string,
    adminUserId?: string,
  ) {
    if (!delta || Number.isNaN(delta)) {
      throw new BadRequestException('Credit adjustment delta must be non-zero.');
    }
    const latest = await this.prisma.whatsappCreditLedger.findFirst({
      where: { restaurantId },
      orderBy: { createdAt: 'desc' },
    });
    const prevBal = latest?.balanceAfter ?? 0;
    const balanceAfter = Math.max(0, prevBal + delta);

    const entry = await this.prisma.whatsappCreditLedger.create({
      data: {
        restaurantId,
        delta,
        balanceAfter,
        reason: reason?.trim() || 'Admin manual credit adjustment',
      },
    });

    await this.writeAudit(
      restaurantId,
      adminUserId,
      'WHATSAPP_CREDITS_ADJUSTED',
      'WhatsappCreditLedger',
      { balanceBefore: prevBal },
      { delta, balanceAfter, reason: entry.reason },
    );

    return entry;
  }

  async updateTenantPlan(
    restaurantId: string,
    planCode: string,
    billingCycle: 'MONTHLY' | 'ANNUAL',
    adminUserId?: string,
  ) {
    const [restaurant, plan] = await Promise.all([
      this.prisma.restaurant.findUnique({
        where: { id: restaurantId },
        include: { subscription: true },
      }),
      this.prisma.subscriptionPlan.findUnique({ where: { code: planCode } }),
    ]);

    if (!restaurant) throw new NotFoundException('Restaurant not found');
    if (!plan) throw new NotFoundException('Subscription plan not found');

    const now = new Date();
    const periodEnd = new Date(
      now.getTime() + (billingCycle === 'ANNUAL' ? 365 : 30) * 24 * 60 * 60 * 1000,
    );

    const sub = await this.prisma.tenantSubscription.upsert({
      where: { restaurantId },
      update: {
        planId: plan.id,
        billingCycle,
        status: 'ACTIVE',
        currentPeriodStart: now,
        currentPeriodEnd: periodEnd,
      },
      create: {
        restaurantId,
        planId: plan.id,
        billingCycle,
        status: 'ACTIVE',
        currency: restaurant.currency,
        currentPeriodStart: now,
        currentPeriodEnd: periodEnd,
      },
    });

    const isInr = restaurant.currency === 'INR';
    const subtotalMinor = isInr
      ? Number(billingCycle === 'ANNUAL' ? plan.annualPriceInrPaise : plan.monthlyPriceInrPaise)
      : billingCycle === 'ANNUAL'
        ? plan.annualPriceUsdCents
        : plan.monthlyPriceUsdCents;
    const taxRate = isInr ? 18 : 0;
    const taxAmountMinor = Math.round((subtotalMinor * taxRate) / 100);
    const totalMinor = subtotalMinor + taxAmountMinor;

    await this.prisma.saasInvoice.create({
      data: {
        invoiceNumber: `TAV-INV-${Date.now().toString().slice(-8)}`,
        restaurantId,
        subscriptionId: sub.id,
        currency: restaurant.currency,
        subtotalMinor: BigInt(subtotalMinor),
        taxRatePercent: taxRate,
        taxAmountMinor: BigInt(taxAmountMinor),
        totalMinor: BigInt(totalMinor),
        status: 'PAID',
        paidAt: now,
      },
    });

    await this.writeAudit(
      restaurantId,
      adminUserId,
      'TENANT_PLAN_CHANGED',
      'TenantSubscription',
      { planId: restaurant.subscription?.planId },
      { planCode, billingCycle },
    );

    return { success: true, planCode, billingCycle };
  }

  async toggleTenantFeature(
    restaurantId: string,
    featureKey: string,
    enabled: boolean,
    adminUserId?: string,
  ) {
    const flag = await this.prisma.tenantFeatureFlag.upsert({
      where: { restaurantId_featureKey: { restaurantId, featureKey } },
      update: { enabled },
      create: { restaurantId, featureKey, enabled },
    });

    await this.writeAudit(
      restaurantId,
      adminUserId,
      'FEATURE_FLAG_TOGGLED',
      'TenantFeatureFlag',
      null,
      { featureKey, enabled },
    );

    return flag;
  }

  async impersonateOwner(restaurantId: string, adminUserId?: string) {
    const owner = await this.prisma.user.findFirst({
      where: { restaurantId, role: UserRole.OWNER, isActive: true },
      include: { restaurant: true },
    });
    if (!owner) {
      throw new NotFoundException('Active owner not found for this restaurant.');
    }

    const token = await this.jwtService.signAsync(
      {
        sub: owner.id,
        restaurantId: owner.restaurantId,
        role: owner.role,
        impersonatedBy: adminUserId || 'platform-admin',
      },
      { expiresIn: '2h' },
    );

    await this.writeAudit(
      restaurantId,
      adminUserId,
      'OWNER_IMPERSONATION_ISSUED',
      'User',
      null,
      { ownerId: owner.id, ownerPhone: owner.phone },
    );

    return {
      accessToken: token,
      user: {
        id: owner.id,
        name: owner.name,
        phone: owner.phone,
        role: owner.role,
        restaurantId: owner.restaurantId,
        restaurantName: owner.restaurant.name,
        restaurantSlug: owner.restaurant.slug,
      },
    };
  }

  async listPlans() {
    const plans = await this.prisma.subscriptionPlan.findMany({
      orderBy: { monthlyPriceInrPaise: 'asc' },
    });
    return plans.map((p) => ({
      ...p,
      monthlyPriceInrPaise: Number(p.monthlyPriceInrPaise),
      annualPriceInrPaise: Number(p.annualPriceInrPaise),
    }));
  }

  async upsertPlan(body: {
    code: string;
    name: string;
    description?: string;
    monthlyPriceInr: number;
    monthlyPriceUsd: number;
    maxTables: number;
    maxRooms: number;
    includedWhatsappCredits: number;
  }) {
    const code = body.code.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_');
    const monthlyInrPaise = BigInt(Math.round(Number(body.monthlyPriceInr) * 100));
    const monthlyUsdCents = Math.round(Number(body.monthlyPriceUsd) * 100);

    const plan = await this.prisma.subscriptionPlan.upsert({
      where: { code },
      update: {
        name: body.name.trim(),
        description: body.description?.trim() || null,
        monthlyPriceInrPaise: monthlyInrPaise,
        monthlyPriceUsdCents: monthlyUsdCents,
        annualPriceInrPaise: monthlyInrPaise * BigInt(10),
        annualPriceUsdCents: monthlyUsdCents * 10,
        maxTables: Number(body.maxTables || 25),
        maxRooms: Number(body.maxRooms || 0),
        includedWhatsappCredits: Number(body.includedWhatsappCredits || 500),
      },
      create: {
        code,
        name: body.name.trim(),
        description: body.description?.trim() || null,
        monthlyPriceInrPaise: monthlyInrPaise,
        monthlyPriceUsdCents: monthlyUsdCents,
        annualPriceInrPaise: monthlyInrPaise * BigInt(10),
        annualPriceUsdCents: monthlyUsdCents * 10,
        maxTables: Number(body.maxTables || 25),
        maxRooms: Number(body.maxRooms || 0),
        includedWhatsappCredits: Number(body.includedWhatsappCredits || 500),
      },
    });

    return {
      ...plan,
      monthlyPriceInrPaise: Number(plan.monthlyPriceInrPaise),
      annualPriceInrPaise: Number(plan.annualPriceInrPaise),
    };
  }

  async listInvoices() {
    const invoices = await this.prisma.saasInvoice.findMany({
      orderBy: { issuedAt: 'desc' },
      take: 100,
      include: { restaurant: { select: { name: true, slug: true } } },
    });
    return invoices.map((inv) => ({
      ...inv,
      subtotalMinor: Number(inv.subtotalMinor),
      taxAmountMinor: Number(inv.taxAmountMinor),
      totalMinor: Number(inv.totalMinor),
      taxRatePercent: Number(inv.taxRatePercent),
    }));
  }

  async updateInvoiceStatus(
    invoiceId: string,
    status: 'PAID' | 'OPEN' | 'FAILED' | 'VOID',
    adminUserId?: string,
  ) {
    const inv = await this.prisma.saasInvoice.findUnique({ where: { id: invoiceId } });
    if (!inv) throw new NotFoundException('Invoice not found.');

    const updated = await this.prisma.saasInvoice.update({
      where: { id: invoiceId },
      data: {
        status,
        paidAt: status === 'PAID' ? new Date() : inv.paidAt,
      },
    });

    await this.writeAudit(
      inv.restaurantId,
      adminUserId,
      'SAAS_INVOICE_UPDATED',
      'SaasInvoice',
      { invoiceNumber: inv.invoiceNumber, status: inv.status },
      { invoiceNumber: inv.invoiceNumber, status },
    );

    return {
      ...updated,
      subtotalMinor: Number(updated.subtotalMinor),
      taxAmountMinor: Number(updated.taxAmountMinor),
      totalMinor: Number(updated.totalMinor),
      taxRatePercent: Number(updated.taxRatePercent),
    };
  }

  // ==================== WHATSAPP MARKETING HUB ====================

  async getWhatsappOverview() {
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    const [templates, campaigns, optOuts, roomSessions, owners] = await Promise.all([
      this.prisma.whatsappTemplate.findMany({ orderBy: { createdAt: 'desc' } }),
      this.prisma.whatsappCampaign.findMany({
        orderBy: { createdAt: 'desc' },
        include: { template: { select: { name: true, category: true } } },
        take: 25,
      }),
      this.prisma.guestWhatsappOptIn.findMany({ where: { optedIn: false } }),
      this.prisma.tableSession.findMany({
        where: { verifiedGuestPhone: { not: null } },
        select: {
          verifiedGuestPhone: true,
          openedAt: true,
          _count: { select: { orders: true } },
        },
      }),
      this.prisma.user.findMany({
        where: { role: UserRole.OWNER, isActive: true },
        select: { phone: true },
      }),
    ]);

    const optedOutSet = new Set(optOuts.map((o) => o.phone));
    const uniquePhones = new Set<string>();
    const repeatPhones = new Set<string>();
    const lapsedPhones = new Set<string>();

    for (const s of roomSessions) {
      const p = s.verifiedGuestPhone;
      if (!p || optedOutSet.has(p)) continue;
      if (uniquePhones.has(p) || s._count.orders >= 2) repeatPhones.add(p);
      uniquePhones.add(p);
      if (s.openedAt < thirtyDaysAgo) lapsedPhones.add(p);
    }

    const ownerAudienceCount = owners.filter((o) => !optedOutSet.has(o.phone)).length;

    return {
      templates,
      campaigns: campaigns.map((c) => ({
        ...c,
        estimatedCostMinor: Number(c.estimatedCostMinor),
      })),
      audienceStats: {
        ROOM_GUESTS: uniquePhones.size,
        B2C_DINERS: uniquePhones.size,
        REPEAT_DINERS: repeatPhones.size,
        LAPSED_DINERS: lapsedPhones.size,
        B2B_OWNERS: ownerAudienceCount,
        OPTED_OUT: optOuts.length,
      },
    };
  }

  async createWhatsappTemplate(body: {
    name: string;
    category: 'MARKETING' | 'UTILITY' | 'AUTHENTICATION';
    language?: string;
    headerText?: string;
    bodyText: string;
    footerText?: string;
    ctaLabel?: string;
    ctaUrl?: string;
  }) {
    const cleanName = body.name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, '_');
    if (!cleanName || !body.bodyText?.trim()) {
      throw new BadRequestException('Template name and body text are required.');
    }

    return this.prisma.whatsappTemplate.create({
      data: {
        name: cleanName,
        category: body.category || 'MARKETING',
        language: body.language || 'en',
        headerText: body.headerText?.trim() || null,
        bodyText: body.bodyText.trim(),
        footerText: body.footerText?.trim() || null,
        ctaLabel: body.ctaLabel?.trim() || null,
        ctaUrl: body.ctaUrl?.trim() || null,
        status: 'APPROVED',
      },
    });
  }

  async launchWhatsappCampaign(
    body: {
      name: string;
      audienceScope:
        | 'B2C_DINERS'
        | 'B2B_OWNERS'
        | 'ROOM_GUESTS'
        | 'REPEAT_DINERS'
        | 'LAPSED_DINERS';
      templateId: string;
      targetRestaurantId?: string;
      testPhone?: string;
      scheduledAt?: string;
    },
    adminUserId?: string,
  ) {
    const template = await this.prisma.whatsappTemplate.findUnique({
      where: { id: body.templateId },
    });
    if (!template) throw new NotFoundException('WhatsApp template not found.');

    const optOuts = await this.prisma.guestWhatsappOptIn.findMany({
      where: { optedIn: false },
    });
    const optedOutSet = new Set(optOuts.map((o) => o.phone));

    const recipients = new Map<string, string>();
    if (body.testPhone?.trim()) {
      recipients.set(body.testPhone.trim(), 'Test Recipient');
    } else if (body.audienceScope === 'B2B_OWNERS') {
      const owners = await this.prisma.user.findMany({
        where: {
          role: UserRole.OWNER,
          isActive: true,
          ...(body.targetRestaurantId ? { restaurantId: body.targetRestaurantId } : {}),
        },
        select: { phone: true, name: true },
      });
      owners.forEach((o) => {
        if (!optedOutSet.has(o.phone)) recipients.set(o.phone, o.name);
      });
    } else {
      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      const sessions = await this.prisma.tableSession.findMany({
        where: {
          verifiedGuestPhone: { not: null },
          ...(body.targetRestaurantId ? { restaurantId: body.targetRestaurantId } : {}),
        },
        select: {
          verifiedGuestPhone: true,
          openedAt: true,
          _count: { select: { orders: true } },
        },
      });
      const seenCount = new Map<string, number>();
      sessions.forEach((s) => {
        if (s.verifiedGuestPhone) {
          seenCount.set(s.verifiedGuestPhone, (seenCount.get(s.verifiedGuestPhone) || 0) + 1);
        }
      });

      sessions.forEach((s) => {
        const phone = s.verifiedGuestPhone;
        if (!phone || optedOutSet.has(phone)) return;
        if (
          body.audienceScope === 'REPEAT_DINERS' &&
          (seenCount.get(phone) || 0) < 2 &&
          s._count.orders < 2
        ) {
          return;
        }
        if (body.audienceScope === 'LAPSED_DINERS' && s.openedAt >= thirtyDaysAgo) {
          return;
        }
        recipients.set(phone, 'Guest');
      });
    }

    const recipientList = Array.from(recipients.entries());
    const now = new Date();
    const scheduledDate = body.scheduledAt ? new Date(body.scheduledAt) : null;
    const isFutureSchedule = scheduledDate && scheduledDate > now;

    const campaign = await this.prisma.whatsappCampaign.create({
      data: {
        name: body.name.trim(),
        audienceScope: body.audienceScope,
        targetRestaurantId: body.targetRestaurantId || null,
        templateId: template.id,
        status: isFutureSchedule ? 'SCHEDULED' : 'COMPLETED',
        scheduledAt: scheduledDate,
        sentAt: isFutureSchedule ? null : now,
        totalRecipients: recipientList.length,
        sentCount: isFutureSchedule ? 0 : recipientList.length,
        deliveredCount: isFutureSchedule ? 0 : recipientList.length,
        readCount: isFutureSchedule ? 0 : Math.max(0, Math.floor(recipientList.length * 0.7)),
        failedCount: 0,
        estimatedCostMinor: BigInt(recipientList.length * 80),
        createdByUserId: adminUserId || null,
      },
      include: { template: { select: { name: true, category: true } } },
    });

    if (recipientList.length > 0) {
      await this.prisma.whatsappMessageLog.createMany({
        data: recipientList.map(([phone, name], idx) => ({
          campaignId: campaign.id,
          restaurantId: body.targetRestaurantId || null,
          recipientPhone: phone,
          recipientName: name,
          providerMessageId: isFutureSchedule ? null : `wamid.sim.${Date.now()}.${idx}`,
          status: isFutureSchedule ? 'QUEUED' : idx < campaign.readCount ? 'READ' : 'DELIVERED',
          sentAt: now,
          deliveredAt: isFutureSchedule ? null : now,
          readAt: !isFutureSchedule && idx < campaign.readCount ? now : null,
        })),
      });
    }

    if (!isFutureSchedule && body.targetRestaurantId && recipientList.length > 0) {
      const latest = await this.prisma.whatsappCreditLedger.findFirst({
        where: { restaurantId: body.targetRestaurantId },
        orderBy: { createdAt: 'desc' },
      });
      const prevBal = latest?.balanceAfter ?? 0;
      await this.prisma.whatsappCreditLedger.create({
        data: {
          restaurantId: body.targetRestaurantId,
          delta: -recipientList.length,
          balanceAfter: prevBal - recipientList.length,
          reason: `Campaign: ${campaign.name}`,
          referenceId: campaign.id,
        },
      });
    }

    return {
      ...campaign,
      estimatedCostMinor: Number(campaign.estimatedCostMinor),
    };
  }

  async getCampaignLogs(campaignId: string) {
    return this.prisma.whatsappMessageLog.findMany({
      where: { campaignId },
      orderBy: { sentAt: 'desc' },
      take: 100,
    });
  }

  async recordOptOut(phone: string) {
    return this.prisma.guestWhatsappOptIn.upsert({
      where: { phone: phone.trim() },
      update: { optedIn: false, optedOutAt: new Date() },
      create: {
        phone: phone.trim(),
        optedIn: false,
        optedOutAt: new Date(),
        source: 'ADMIN_MANUAL',
      },
    });
  }

  async getSystemHealth(actionFilter?: string) {
    let dbOk = false;
    let redisOk = false;
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      dbOk = true;
    } catch {
      dbOk = false;
    }
    try {
      const pong = await this.redis.get('__health_ping__');
      redisOk = pong === null || typeof pong === 'string';
    } catch {
      redisOk = false;
    }

    const [auditLogs, platformAdmins] = await Promise.all([
      this.prisma.auditLog.findMany({
        where: actionFilter?.trim()
          ? { action: { contains: actionFilter.trim(), mode: 'insensitive' } }
          : undefined,
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: {
          restaurant: { select: { name: true, slug: true } },
          user: { select: { name: true, role: true } },
        },
      }),
      this.prisma.user.findMany({
        where: { role: UserRole.PLATFORM_ADMIN },
        select: { id: true, name: true, phone: true, isActive: true, createdAt: true },
        orderBy: { createdAt: 'asc' },
      }),
    ]);

    return {
      services: {
        api: 'HEALTHY',
        postgres: dbOk ? 'HEALTHY' : 'DEGRADED',
        redis: redisOk ? 'HEALTHY' : 'DEGRADED',
        whatsappCloudApi: process.env.WHATSAPP_CLOUD_ACCESS_TOKEN ? 'CONNECTED' : 'DEMO_MODE',
      },
      uptimeSeconds: Math.round(process.uptime()),
      memoryMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
      auditLogs,
      platformAdmins,
    };
  }

  async addPlatformAdmin(name: string, phone: string, adminUserId?: string) {
    const cleanPhone = phone.trim();
    if (!name.trim() || !cleanPhone) {
      throw new BadRequestException('Name and phone are required.');
    }
    const existing = await this.prisma.user.findUnique({ where: { phone: cleanPhone } });
    if (existing) {
      throw new BadRequestException('Phone number is already registered.');
    }

    const firstRestaurant = await this.prisma.restaurant.findFirst({
      orderBy: { createdAt: 'asc' },
    });
    if (!firstRestaurant) {
      throw new BadRequestException('At least one restaurant must exist.');
    }

    const created = await this.prisma.user.create({
      data: {
        restaurantId: firstRestaurant.id,
        name: name.trim(),
        phone: cleanPhone,
        role: UserRole.PLATFORM_ADMIN,
        isActive: true,
      },
    });

    await this.writeAudit(
      firstRestaurant.id,
      adminUserId,
      'PLATFORM_ADMIN_ADDED',
      'User',
      null,
      { name: created.name, phone: created.phone },
    );

    return created;
  }
}
