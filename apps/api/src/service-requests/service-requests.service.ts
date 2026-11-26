import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { CreateServiceRequestDto, ServiceRequestStatus } from '@tavolo/shared-types';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class ServiceRequestsService {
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

  async createRequest(dto: CreateServiceRequestDto) {
    const table = await this.prisma.table.findUnique({
      where: { id: dto.tableId },
    });
    if (!table) {
      throw new NotFoundException('Table not found');
    }

    const restaurantId = (await this.resolveRestaurantId(dto.restaurantId)) || table.restaurantId;

    const request = await this.prisma.serviceRequest.create({
      data: {
        restaurantId,
        tableId: dto.tableId,
        type: dto.type,
        status: ServiceRequestStatus.PENDING,
      },
      include: {
        table: true,
      },
    });

    // Realtime chime on Waiter/Biller staff devices
    this.realtime.broadcastServiceRequest(restaurantId, request);

    return request;
  }

  async getPendingRequests(restaurantId ?: string) {
      const resolvedId = await this.resolveRestaurantId(restaurantId);
      if (!resolvedId) return [];

      return this.prisma.serviceRequest.findMany({
        where: {
          restaurantId: resolvedId,
          status: ServiceRequestStatus.PENDING,
        },
        include: { table: true },
        orderBy: { createdAt: 'desc' },
      });
    }

  async resolveRequest(requestId: string, staffUserId ?: string) {
        const updated = await this.prisma.serviceRequest.update({
          where: { id: requestId },
          data: {
            status: ServiceRequestStatus.RESOLVED,
            acknowledgedBy: staffUserId || null,
          },
        });

        this.realtime.broadcastServiceRequestResolved(updated.restaurantId, updated.id);
        return updated;
      }
}
