import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import {
  OrderStatus,
  SessionStatus,
  CreateOrderDto,
  UpdateOrderStatusDto,
} from '@tavolo/shared-types';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class OrdersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeGateway,
  ) { }

  private async resolveRestaurantId(restaurantId?: string): Promise<string | null> {
    if (restaurantId && UUID_REGEX.test(restaurantId)) {
      const found = await this.prisma.restaurant.findUnique({ where: { id: restaurantId } });
      if (found) return found.id;
    }
    const fallback =
      (await this.prisma.restaurant.findUnique({ where: { slug: 'wharf' } })) ||
      (await this.prisma.restaurant.findFirst({ where: { isActive: true } })) ||
      (await this.prisma.restaurant.findFirst());
    return fallback?.id || null;
  }

  private serializeOrder(o: any) {
    const customerPhone =
      o.table?.type === 'ROOM'
        ? o.session?.verifiedGuestPhone || o.customerPhone || null
        : null;

    return {
      ...o,
      customerPhone,
      subtotalPaise: Number(o.subtotalPaise),
      taxPaise: Number(o.taxPaise),
      totalPaise: Number(o.totalPaise),
      items: (o.items || []).map((i: any) => ({
        ...i,
        unitPricePaise: Number(i.unitPricePaise),
        ...(i.menuItem
          ? {
              menuItem: {
                ...i.menuItem,
                basePricePaise: Number(i.menuItem.basePricePaise),
              },
            }
          : {}),
      })),
    };
  }

  async createOrder(
    dto: CreateOrderDto,
    options?: { skipRoomPhoneCheck?: boolean },
  ) {
    // 1. Idempotency Check
    const existingOrder = await this.prisma.order.findUnique({
      where: { idempotencyKey: dto.idempotencyKey },
      include: {
        items: { include: { menuItem: { include: { category: true } } } },
        table: true,
      },
    });
    if (existingOrder) {
      return this.serializeOrder(existingOrder);
    }

    // 2. Fetch Restaurant & Active Table Session
    const restaurant = await this.prisma.restaurant.findUnique({
      where: { id: dto.restaurantId },
    });
    if (!restaurant) {
      throw new NotFoundException('Restaurant not found');
    }

    const session = await this.prisma.tableSession.findUnique({
      where: { id: dto.sessionId },
      include: { table: true },
    });
    if (!session || session.status === 'CLOSED') {
      throw new BadRequestException('Table session is invalid or closed');
    }

    if (session.table?.type === 'ROOM' && !options?.skipRoomPhoneCheck) {
      const rows = await this.prisma.$queryRaw<
        Array<{ verifiedGuestPhone: string | null }>
      >`
        SELECT "verifiedGuestPhone" FROM "table_sessions" WHERE "id" = ${session.id} LIMIT 1
      `;
      const verifiedPhone = rows[0]?.verifiedGuestPhone?.trim();
      if (!verifiedPhone) {
        throw new BadRequestException(
          'Please verify your WhatsApp number via OTP before placing a room order.',
        );
      }
    }

    // 3. Fetch Menu Items to Freeze Snapshots
    const itemIds = dto.items.map((i) => i.menuItemId);
    const menuItems = await this.prisma.menuItem.findMany({
      where: { id: { in: itemIds }, restaurantId: dto.restaurantId },
    });
    const menuMap = new Map<string, any>(menuItems.map((m: any) => [m.id, m]));

    // Validate availability
    for (const itemInput of dto.items) {
      const dbItem = menuMap.get(itemInput.menuItemId);
      if (!dbItem) {
        throw new NotFoundException(`Menu item ${itemInput.menuItemId} not found`);
      }
      if (!dbItem.isAvailable) {
        throw new BadRequestException(`Item "${dbItem.name}" is sold out`);
      }
    }

    // 4. Calculate Subtotal & GST
    let subtotalPaise = BigInt(0);
    const orderItemsToCreate = dto.items.map((itemInput) => {
      const dbItem = menuMap.get(itemInput.menuItemId)!;
      let modifierExtraPaise = BigInt(0);
      itemInput.selectedModifiers.forEach((m) => {
        modifierExtraPaise += BigInt(m.priceDeltaPaise);
      });
      const unitPricePaise = dbItem.basePricePaise + modifierExtraPaise;
      const lineTotalPaise = unitPricePaise * BigInt(itemInput.quantity);
      subtotalPaise += lineTotalPaise;

      return {
        menuItemId: dbItem.id,
        itemNameSnapshot: dbItem.name,
        unitPricePaise,
        quantity: itemInput.quantity,
        selectedModifiersSnapshot: itemInput.selectedModifiers as any,
        specialNotes: itemInput.specialNotes || null,
        status: OrderStatus.PLACED,
      };
    });

    const taxPercentage = Number(restaurant.taxGstPercentage);
    const taxPaise = BigInt(Math.round((Number(subtotalPaise) * taxPercentage) / 100));
    const totalPaise = subtotalPaise + taxPaise;

    // 5. Database Transaction (ACID write)
    const newOrder = await this.prisma.$transaction(async (tx) => {
      const priorActiveOrders = await tx.order.count({
        where: {
          sessionId: dto.sessionId,
          status: { notIn: [OrderStatus.CANCELLED, OrderStatus.REJECTED] },
        },
      });

      const order = await tx.order.create({
        data: {
          restaurantId: dto.restaurantId,
          sessionId: dto.sessionId,
          tableId: dto.tableId,
          idempotencyKey: dto.idempotencyKey,
          status: OrderStatus.PLACED,
          subtotalPaise,
          taxPaise,
          totalPaise,
          items: {
            create: orderItemsToCreate,
          },
        },
        include: {
          items: { include: { menuItem: { include: { category: true } } } },
          table: true,
          session: true,
        },
      });

      await tx.tableSession.update({
        where: { id: dto.sessionId },
        data: {
          totalAmountPaise: { increment: totalPaise },
          ...(priorActiveOrders === 0 ? { openedAt: new Date() } : {}),
        },
      });

      await tx.orderEvent.create({
        data: {
          orderId: order.id,
          toStatus: OrderStatus.PLACED,
          metadata: { subtotalPaise: subtotalPaise.toString(), totalPaise: totalPaise.toString() },
        },
      });

      return order;
    });

      const serialized = this.serializeOrder(newOrder);
      this.realtime.broadcastNewOrder(dto.restaurantId, serialized);
      return serialized;
    }

  /**
   * Creates a manual POS order from the Biller terminal (auto-opening TableSession if vacant)
   */
  async createPosOrder(body: {
      restaurantId?: string;
      tableId: string;
      items: Array<{ menuItemId: string; quantity: number; specialNotes?: string }>;
    }) {
      const table = await this.prisma.table.findUnique({ where: { id: body.tableId } });
      if(!table) {
        throw new NotFoundException('Table or Room not found');
      }

    let session = await this.prisma.tableSession.findFirst({
        where: {
          tableId: table.id,
          status: { in: [SessionStatus.OPEN, SessionStatus.BILL_REQUESTED] },
        },
      });

          if(!session) {
            session = await this.prisma.tableSession.create({
              data: {
                restaurantId: table.restaurantId,
                tableId: table.id,
                status: SessionStatus.OPEN,
                guestCount: 2,
              },
            });
          }

    return this.createOrder(
      {
        restaurantId: table.restaurantId,
        tableId: table.id,
        sessionId: session.id,
        idempotencyKey: `pos-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`,
        items: body.items.map((it) => ({
          menuItemId: it.menuItemId,
          quantity: it.quantity,
          selectedModifiers: [],
          specialNotes: it.specialNotes,
        })),
      },
      { skipRoomPhoneCheck: true },
    );
      }

  async updateOrderStatus(orderId: string, dto: UpdateOrderStatusDto, userId?: string) {
        const order = await this.prisma.order.findUnique({
          where: { id: orderId },
          include: { table: true },
        });
        if (!order) {
          throw new NotFoundException('Order not found');
        }

        const validTransitions: Record<OrderStatus, OrderStatus[]> = {
          [OrderStatus.PLACED]: [
            OrderStatus.ACCEPTED,
            OrderStatus.PREPARING,
            OrderStatus.READY,
            OrderStatus.SERVED,
            OrderStatus.REJECTED,
            OrderStatus.CANCELLED,
          ],
          [OrderStatus.ACCEPTED]: [
            OrderStatus.PREPARING,
            OrderStatus.READY,
            OrderStatus.SERVED,
            OrderStatus.CANCELLED,
          ],
          [OrderStatus.PREPARING]: [
            OrderStatus.READY,
            OrderStatus.SERVED,
            OrderStatus.CANCELLED,
          ],
          [OrderStatus.READY]: [OrderStatus.SERVED, OrderStatus.PREPARING],
          [OrderStatus.SERVED]: [],
          [OrderStatus.CANCELLED]: [],
          [OrderStatus.REJECTED]: [],
        };

        const allowed = validTransitions[order.status as OrderStatus] || [];
        if (!allowed.includes(dto.status)) {
          throw new BadRequestException(
            `Cannot transition order from "${order.status}" to "${dto.status}"`,
          );
        }

        const updated = await this.prisma.$transaction(async (tx) => {
          const u = await tx.order.update({
            where: { id: orderId },
            data: {
              status: dto.status,
              acceptedAt:
                dto.status === OrderStatus.ACCEPTED || dto.status === OrderStatus.PREPARING
                  ? new Date()
                  : undefined,
              readyAt: dto.status === OrderStatus.READY ? new Date() : undefined,
              servedAt: dto.status === OrderStatus.SERVED ? new Date() : undefined,
            },
          });

          await tx.orderItem.updateMany({
            where: { orderId },
            data: { status: dto.status },
          });

          await tx.orderEvent.create({
            data: {
              orderId,
              fromStatus: order.status as OrderStatus,
              toStatus: dto.status,
              changedByUserId: userId || null,
              metadata: dto as any,
            },
          });

          if (
            dto.status === OrderStatus.CANCELLED ||
            dto.status === OrderStatus.REJECTED
          ) {
            const activeTotals = await tx.order.aggregate({
              where: {
                sessionId: order.sessionId,
                status: { notIn: [OrderStatus.CANCELLED, OrderStatus.REJECTED] },
              },
              _sum: { totalPaise: true },
            });
            await tx.tableSession.update({
              where: { id: order.sessionId },
              data: {
                totalAmountPaise: activeTotals._sum.totalPaise ?? BigInt(0),
              },
            });
          }

          return u;
        });

        this.realtime.broadcastOrderStatus(order.restaurantId, order.sessionId, {
          orderId: order.id,
          tableNumber: order.table.tableNumber,
          status: dto.status,
          updatedAt: new Date().toISOString(),
        });

        return this.serializeOrder(updated);
      }

  async getLiveOrders(restaurantId ?: string) {
          const resolvedId = await this.resolveRestaurantId(restaurantId);
          if (!resolvedId) return [];

          const orders = await this.prisma.order.findMany({
            where: {
              restaurantId: resolvedId,
              status: {
                in: [OrderStatus.PLACED, OrderStatus.ACCEPTED, OrderStatus.PREPARING, OrderStatus.READY],
              },
            },
            include: {
              items: { include: { menuItem: { include: { category: true } } } },
              table: true,
              session: true,
            },
            orderBy: { placedAt: 'desc' },
          });

          return orders.map((o) => this.serializeOrder(o));
        }

  async getAllOrders(restaurantId ?: string) {
          const resolvedId = await this.resolveRestaurantId(restaurantId);
          if (!resolvedId) return [];

          const orders = await this.prisma.order.findMany({
            where: { restaurantId: resolvedId },
            include: {
              items: { include: { menuItem: { include: { category: true } } } },
              table: true,
              session: true,
            },
            orderBy: { placedAt: 'desc' },
            take: 100,
          });

          return orders.map((o) => this.serializeOrder(o));
        }
      }
