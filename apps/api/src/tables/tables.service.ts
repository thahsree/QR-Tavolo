import {
  Injectable,
  Optional,
  UnauthorizedException,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { QrCryptoService } from '../common/qr-crypto.service';
import { WhatsappOtpService } from '../common/whatsapp-otp.service';
import { resolveRestaurantContactPhone } from '../common/restaurant-contact';
import {
  SessionStatus,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
  CreateTableDto,
  UpdateTableDto,
  SendRoomWhatsappOtpDto,
  VerifyRoomWhatsappOtpDto,
} from '@tavolo/shared-types';
import * as crypto from 'crypto';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class TablesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly qrCrypto: QrCryptoService,
    @Optional() private readonly whatsappOtp?: WhatsappOtpService,
  ) { }

  /**
   * Resolves a restaurant record by UUID, slug, or defaults to the primary active restaurant.
   */
  private async resolveRestaurant(restaurantId?: string, restaurantSlug?: string) {
    if (restaurantId && UUID_REGEX.test(restaurantId)) {
      const byId = await this.prisma.restaurant.findUnique({
        where: { id: restaurantId },
      });
      if (byId) return byId;
    }

    if (restaurantSlug) {
      const bySlug = await this.prisma.restaurant.findUnique({
        where: { slug: restaurantSlug },
      });
      if (bySlug) return bySlug;
    }

    const defaultRestaurant =
      (await this.prisma.restaurant.findUnique({ where: { slug: 'wharf' } })) ||
      (await this.prisma.restaurant.findFirst({ where: { isActive: true } })) ||
      (await this.prisma.restaurant.findFirst());

    if (!defaultRestaurant) {
      throw new NotFoundException('No active restaurant found in database');
    }

    return defaultRestaurant;
  }

  private mergeActiveSessions(sessions: any[] = []) {
    const active = sessions.filter(Boolean);
    if (active.length === 0) return undefined;
    if (active.length === 1) return active[0];

    const primary =
      active.find((s) => Array.isArray(s.orders) && s.orders.length > 0) ||
      active[0];
    const hasBillRequested = active.some(
      (s) => s.status === SessionStatus.BILL_REQUESTED,
    );
    const verifiedGuestPhone =
      active.find((s) => s.verifiedGuestPhone)?.verifiedGuestPhone ||
      primary.verifiedGuestPhone ||
      null;

    return {
      ...primary,
      verifiedGuestPhone,
      status: hasBillRequested ? SessionStatus.BILL_REQUESTED : primary.status,
      totalAmountPaise: active.reduce(
        (sum, s) => sum + BigInt(s.totalAmountPaise || 0),
        BigInt(0),
      ),
      orders: active.flatMap((s) => (Array.isArray(s.orders) ? s.orders : [])),
    };
  }

  private formatTableResponse(t: any, restaurantSlug: string, activeSession?: any) {
    const token = this.qrCrypto.generateSignedToken(
      restaurantSlug,
      t.tableNumber,
      t.qrVersion,
      t.qrSecretSalt,
    );

    const activeOrders = Array.isArray(activeSession?.orders)
      ? activeSession.orders
      : [];
    const items = activeOrders.flatMap((o: any) =>
      (o.items || []).map((it: any) => ({
        id: it.id,
        orderId: o.id,
        orderStatus: o.status,
        placedAt: o.placedAt,
        name: it.itemNameSnapshot,
        category: 'Order',
        qty: it.quantity,
        price: Number(it.unitPricePaise) / 100,
        isVeg: true,
        status:
          o.status === 'READY'
            ? 'READY'
            : o.status === 'SERVED'
              ? 'SERVED'
              : 'PREPARING',
        notes: it.specialNotes || undefined,
      })),
    );
    const computedOrdersTotalPaise = activeOrders.reduce(
      (sum: number, o: any) => sum + Number(o.totalPaise || 0),
      0,
    );
    // An empty or zero-value session (e.g. from QR scan without ordering, or cancelled orders) stays VACANT
    const hasBillableOrder =
      Boolean(activeSession) && items.length > 0 && computedOrdersTotalPaise > 0;
    const effectiveSession = hasBillableOrder ? activeSession : null;
    const guestPhone =
      effectiveSession?.verifiedGuestPhone?.trim() || null;

    return {
      id: t.id,
      restaurantId: t.restaurantId,
      type: (t.type as 'TABLE' | 'ROOM') || 'TABLE',
      tableNumber: t.tableNumber,
      sectionName: t.sectionName,
      capacity: t.capacity ?? 4,
      floorNumber: t.floorNumber ?? null,
      qrVersion: t.qrVersion,
      isActive: t.isActive,
      signedToken: token,
      qrDeepLinkUrl: `/r/${restaurantSlug}/t/${token}`,
      status: effectiveSession ? effectiveSession.status : 'VACANT',
      customerPhone: (t.type === 'ROOM' || (t.type as any) === 'ROOM') ? guestPhone : null,
      activeSession: effectiveSession
        ? {
          id: effectiveSession.id,
          startedAt: effectiveSession.startedAt ?? effectiveSession.openedAt,
          guestCount: effectiveSession.guestCount,
          verifiedGuestPhone: guestPhone,
          customerPhone: guestPhone,
          totalAmountPaise: computedOrdersTotalPaise,
          pendingOrdersCount: activeOrders.filter(
            (o: any) => !['SERVED', 'CANCELLED', 'REJECTED'].includes(o.status),
          ).length,
          items,
        }
        : null,
      createdAt: t.createdAt,
    };
  }

  /**
   * Verifies diner table QR token and returns or opens an active table session
   */
  async verifyTableAccess(restaurantSlug: string, token: string) {
    const restaurant = await this.prisma.restaurant.findUnique({
      where: { slug: restaurantSlug },
    });
    if (!restaurant) {
      throw new NotFoundException(`Restaurant "${restaurantSlug}" not found`);
    }

    // Parse token: t_{tableNumber}_v{version}.{signature}
    const tokenRegex = /^t_(.+)_v(\d+)\.([a-f0-9]{32})$/;
    const match = token.match(tokenRegex);
    if (!match) {
      throw new UnauthorizedException('Invalid QR code format');
    }

    const [, tableNumber, versionStr] = match;
    const version = parseInt(versionStr, 10);

    const table = await this.prisma.table.findUnique({
      where: {
        restaurantId_tableNumber: {
          restaurantId: restaurant.id,
          tableNumber,
        },
      },
    });

    if (!table || !table.isActive) {
      throw new NotFoundException(`Table "${tableNumber}" is inactive or not found`);
    }

    // Verify HMAC signature
    const isValid = this.qrCrypto.verifySignedToken(
      token,
      restaurantSlug,
      tableNumber,
      table.qrVersion,
      table.qrSecretSalt,
    );

    if (!isValid || version !== table.qrVersion) {
      throw new UnauthorizedException(
        'QR code is invalid or has expired. Please ask staff for a fresh QR scan.',
      );
    }

    // Find or create active table session atomically so concurrent scans never split orders
    const session = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${table.id}))`;

      const openSessions = await tx.tableSession.findMany({
        where: {
          restaurantId: restaurant.id,
          tableId: table.id,
          status: { in: [SessionStatus.OPEN, SessionStatus.BILL_REQUESTED] },
        },
        include: {
          orders: {
            include: { items: true },
            orderBy: { placedAt: 'desc' },
          },
        },
        orderBy: [{ orders: { _count: 'desc' } }, { openedAt: 'asc' }],
      });

      if (openSessions.length > 0) {
        return openSessions[0];
      }

      return tx.tableSession.create({
        data: {
          restaurantId: restaurant.id,
          tableId: table.id,
          status: SessionStatus.OPEN,
          guestCount: 2,
        },
        include: {
          orders: {
            include: { items: true },
          },
        },
      });
    });

    const contactPhone = await resolveRestaurantContactPhone(this.prisma, restaurant);
    const verifiedRows = await this.prisma.$queryRaw<
      Array<{ verifiedGuestPhone: string | null }>
    >`
      SELECT "verifiedGuestPhone" FROM "table_sessions" WHERE "id" = ${session.id} LIMIT 1
    `;
    const verifiedGuestPhone = verifiedRows[0]?.verifiedGuestPhone?.trim() || null;

    return {
      restaurant: {
        id: restaurant.id,
        name: restaurant.name,
        slug: restaurant.slug,
        contactPhone,
        brandPrimaryColor: restaurant.brandPrimaryColor,
        taxGstPercentage: Number(restaurant.taxGstPercentage),
      },
      table: {
        id: table.id,
        type: table.type,
        tableNumber: table.tableNumber,
        sectionName: table.sectionName,
        capacity: table.capacity,
        floorNumber: table.floorNumber,
      },
      session: {
        id: session.id,
        status: session.status,
        verifiedGuestPhone,
        totalAmountPaise: Number(session.totalAmountPaise),
        orders: session.orders.map((o) => ({
          ...o,
          subtotalPaise: Number(o.subtotalPaise),
          taxPaise: Number(o.taxPaise),
          totalPaise: Number(o.totalPaise),
          items: o.items.map((i) => ({
            ...i,
            unitPricePaise: Number(i.unitPricePaise),
          })),
        })),
      },
    };
  }

  /**
   * Creates a new Dining Table or Hotel Room and generates its signed QR token
   */
  async createTable(dto: CreateTableDto) {
    const restaurant = await this.resolveRestaurant(dto.restaurantId, dto.restaurantSlug);
    const cleanNum = dto.tableNumber.trim();
    const spaceType = dto.type || 'TABLE';
    const isRoom = spaceType === 'ROOM';
    const floorNumber = isRoom ? (dto.floorNumber?.trim() || '1') : null;
    const sectionName =
      dto.sectionName?.trim() || (isRoom ? `Floor ${floorNumber}` : 'Main Dining');
    const capacity = isRoom ? (dto.capacity ?? 2) : (dto.capacity ?? 4);

    const existing = await this.prisma.table.findUnique({
      where: {
        restaurantId_tableNumber: {
          restaurantId: restaurant.id,
          tableNumber: cleanNum,
        },
      },
    });

    if (existing) {
      if (existing.isActive) {
        throw new BadRequestException(
          `${isRoom ? 'Room' : 'Table'} "${cleanNum}" already exists in this branch.`,
        );
      }

      // Reactivate previously deleted space with fresh salt & bumped QR version
      const reactivated = await this.prisma.table.update({
        where: { id: existing.id },
        data: {
          type: spaceType,
          sectionName,
          capacity,
          floorNumber,
          qrSecretSalt: crypto.randomBytes(16).toString('hex'),
          qrVersion: existing.qrVersion + 1,
          isActive: true,
          createdAt: new Date(),
        },
      });

      return this.formatTableResponse(reactivated, restaurant.slug);
    }

    const created = await this.prisma.table.create({
      data: {
        restaurantId: restaurant.id,
        type: spaceType,
        tableNumber: cleanNum,
        sectionName,
        capacity,
        floorNumber,
        qrSecretSalt: crypto.randomBytes(16).toString('hex'),
        qrVersion: 1,
        isActive: true,
      },
    });

    return this.formatTableResponse(created, restaurant.slug);
  }

  /**
   * Updates an existing Dining Table or Hotel Room
   */
  async updateTable(tableId: string, dto: UpdateTableDto) {
    const existing = await this.prisma.table.findUnique({
      where: { id: tableId },
      include: {
        restaurant: true,
        sessions: {
          where: { status: { in: [SessionStatus.OPEN, SessionStatus.BILL_REQUESTED] } },
          include: {
            orders: {
              where: { status: { notIn: ['CANCELLED', 'REJECTED'] } },
              include: { items: true },
            },
          },
        },
      },
    });

    if (!existing) {
      throw new NotFoundException('Table or Room not found');
    }

    const nextNumber = dto.tableNumber?.trim() || existing.tableNumber;
    const nextType = dto.type || existing.type;
    const isRoom = nextType === 'ROOM';

    if (nextNumber !== existing.tableNumber) {
      const conflict = await this.prisma.table.findUnique({
        where: {
          restaurantId_tableNumber: {
            restaurantId: existing.restaurantId,
            tableNumber: nextNumber,
          },
        },
      });
      if (conflict && conflict.id !== existing.id && conflict.isActive) {
        throw new BadRequestException(
          `${isRoom ? 'Room' : 'Table'} "${nextNumber}" already exists.`,
        );
      }
      // Remove inactive conflict so unique constraint allows renaming
      if (conflict && conflict.id !== existing.id && !conflict.isActive) {
        await this.prisma.table.delete({ where: { id: conflict.id } });
      }
    }

    const updated = await this.prisma.table.update({
      where: { id: tableId },
      data: {
        type: nextType,
        tableNumber: nextNumber,
        sectionName:
          dto.sectionName?.trim() ??
          (isRoom && dto.floorNumber ? `Floor ${dto.floorNumber.trim()}` : existing.sectionName),
        capacity: dto.capacity ?? existing.capacity,
        floorNumber: isRoom ? (dto.floorNumber !== undefined ? dto.floorNumber : existing.floorNumber || '1') : null,
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
      },
    });

    return this.formatTableResponse(
      updated,
      existing.restaurant.slug,
      this.mergeActiveSessions(existing.sessions),
    );
  }

  /**
   * Soft-deletes a Dining Table or Hotel Room so active historical orders remain intact
   */
  async deleteTable(tableId: string) {
    const existing = await this.prisma.table.findUnique({
      where: { id: tableId },
    });

    if (!existing || !existing.isActive) {
      throw new NotFoundException('Table or Room not found');
    }

    await this.prisma.table.update({
      where: { id: tableId },
      data: { isActive: false },
    });

    return {
      success: true,
      id: tableId,
      message: `${existing.type === 'ROOM' ? 'Room' : 'Table'} ${existing.tableNumber} deleted successfully`,
    };
  }

  /**
   * Regenerates QR token if physical stand sticker was compromised or scanned from outside
   */
  async regenerateTableQR(restaurantId: string, tableId: string) {
    const restaurant = await this.resolveRestaurant(restaurantId);
    const table = await this.prisma.table.findUnique({
      where: { id: tableId },
      include: { restaurant: true },
    });
    if (!table || table.restaurantId !== restaurant.id) {
      throw new NotFoundException('Table not found');
    }

    const newSalt = crypto.randomBytes(16).toString('hex');
    const newVersion = table.qrVersion + 1;

    const updated = await this.prisma.table.update({
      where: { id: tableId },
      data: {
        qrSecretSalt: newSalt,
        qrVersion: newVersion,
      },
    });

    const newToken = this.qrCrypto.generateSignedToken(
      table.restaurant.slug,
      table.tableNumber,
      newVersion,
      newSalt,
    );

    return {
      tableId: updated.id,
      tableNumber: updated.tableNumber,
      qrVersion: updated.qrVersion,
      signedToken: newToken,
      qrDeepLinkUrl: `/r/${table.restaurant.slug}/t/${newToken}`,
    };
  }

  async getAllTablesForRestaurant(restaurantId?: string, restaurantSlug?: string) {
    const restaurant = await this.resolveRestaurant(restaurantId, restaurantSlug);

    const tables = await this.prisma.table.findMany({
      where: { restaurantId: restaurant.id, isActive: true },
      include: {
        sessions: {
          where: { status: { in: [SessionStatus.OPEN, SessionStatus.BILL_REQUESTED] } },
          include: {
            orders: {
              where: { status: { notIn: ['CANCELLED', 'REJECTED'] } },
              include: { items: true },
              orderBy: { placedAt: 'desc' },
            },
          },
          orderBy: { openedAt: 'asc' },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return tables.map((t) =>
      this.formatTableResponse(
        t,
        restaurant.slug,
        this.mergeActiveSessions(t.sessions),
      ),
    );
  }

  /**
   * Settles active bill on a table/room, records payment, marks open orders SERVED, and vacates space
   */
  async settleTable(
    tableId: string,
    body: { amountPaise: number; method?: PaymentMethod },
  ) {
    const table = await this.prisma.table.findUnique({
      where: { id: tableId },
      include: {
        sessions: {
          where: { status: { in: [SessionStatus.OPEN, SessionStatus.BILL_REQUESTED] } },
          orderBy: { openedAt: 'asc' },
        },
      },
    });
    if (!table) {
      throw new NotFoundException('Table or Room not found');
    }

    const activeSessions = table.sessions;
    if (activeSessions.length === 0) {
      return { success: true, tableId, message: 'No active session to settle' };
    }

    const activeSessionIds = activeSessions.map((s) => s.id);
    const primarySession = activeSessions[0];
    const combinedSessionPaise = activeSessions.reduce(
      (sum, s) => sum + BigInt(s.totalAmountPaise || 0),
      BigInt(0),
    );
    const settledAmountPaise = BigInt(
      Math.max(0, Math.round(body.amountPaise || Number(combinedSessionPaise))),
    );
    const paymentMethod = body.method || PaymentMethod.CASH;

    await this.prisma.$transaction(async (tx) => {
      await tx.order.updateMany({
        where: {
          sessionId: { in: activeSessionIds },
          status: { in: [OrderStatus.PLACED, OrderStatus.ACCEPTED, OrderStatus.PREPARING, OrderStatus.READY] },
        },
        data: { status: OrderStatus.SERVED, servedAt: new Date() },
      });

      await tx.payment.create({
        data: {
          restaurantId: table.restaurantId,
          sessionId: primarySession.id,
          amountPaise: settledAmountPaise,
          method: paymentMethod,
          status: PaymentStatus.SUCCESS,
          idempotencyKey: `settle-${primarySession.id}-${Date.now()}`,
        },
      });

      await tx.tableSession.update({
        where: { id: primarySession.id },
        data: {
          status: SessionStatus.CLOSED,
          paidAmountPaise: settledAmountPaise,
          closedAt: new Date(),
        },
      });

      const extraIds = activeSessionIds.filter((id) => id !== primarySession.id);
      if (extraIds.length > 0) {
        await tx.tableSession.updateMany({
          where: { id: { in: extraIds } },
          data: {
            status: SessionStatus.CLOSED,
            closedAt: new Date(),
          },
        });
      }
    });

    return {
      success: true,
      tableId,
      sessionId: primarySession.id,
      status: 'VACANT',
    };
  }

  private async requireActiveRoomSession(
    restaurantId: string,
    tableId: string,
    sessionId: string,
  ) {
    const session = await this.prisma.tableSession.findUnique({
      where: { id: sessionId },
      include: { table: true },
    });

    if (
      !session ||
      session.status === SessionStatus.CLOSED ||
      session.tableId !== tableId ||
      session.restaurantId !== restaurantId
    ) {
      throw new BadRequestException('Room session is invalid or closed.');
    }

    if (session.table?.type !== 'ROOM') {
      throw new BadRequestException(
        'WhatsApp OTP verification is only required for hotel rooms.',
      );
    }

    return session;
  }

  async sendRoomWhatsappOtp(dto: SendRoomWhatsappOtpDto) {
    if (!this.whatsappOtp) {
      throw new BadRequestException('WhatsApp OTP service is unavailable.');
    }
    const session = await this.requireActiveRoomSession(
      dto.restaurantId,
      dto.tableId,
      dto.sessionId,
    );
    return this.whatsappOtp.sendRoomOtp(session.id, dto.phone);
  }

  async verifyRoomWhatsappOtp(dto: VerifyRoomWhatsappOtpDto) {
    if (!this.whatsappOtp) {
      throw new BadRequestException('WhatsApp OTP service is unavailable.');
    }
    const session = await this.requireActiveRoomSession(
      dto.restaurantId,
      dto.tableId,
      dto.sessionId,
    );
    const verifiedPhone = await this.whatsappOtp.verifyRoomOtp(
      session.id,
      dto.phone,
      dto.otp,
    );

    await this.prisma.$executeRaw`
      UPDATE "table_sessions"
      SET "verifiedGuestPhone" = ${verifiedPhone}, "guestPhoneVerifiedAt" = NOW()
      WHERE "id" = ${session.id}
    `;

    return {
      verified: true,
      sessionId: session.id,
      verifiedGuestPhone: verifiedPhone,
    };
  }
}
