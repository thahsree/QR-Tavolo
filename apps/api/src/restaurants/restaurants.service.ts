import { Injectable, NotFoundException } from '@nestjs/common';
import { UpdateRestaurantContactDto } from '@tavolo/shared-types';
import { PrismaService } from '../common/prisma.service';
import { RedisService } from '../common/redis.service';
import { resolveRestaurantContactPhone } from '../common/restaurant-contact';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class RestaurantsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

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

  async getProfile(restaurantId?: string, restaurantSlug?: string) {
    const restaurant = await this.resolveRestaurant(restaurantId, restaurantSlug);
    const contactPhone = await resolveRestaurantContactPhone(this.prisma, restaurant);

    return {
      id: restaurant.id,
      name: restaurant.name,
      slug: restaurant.slug,
      contactPhone,
      currency: restaurant.currency || 'INR',
      taxGstPercentage: Number(restaurant.taxGstPercentage),
    };
  }

  async updateContactPhone(dto: UpdateRestaurantContactDto) {
    const restaurant = await this.resolveRestaurant(dto.restaurantId, dto.restaurantSlug);
    const cleanedPhone = dto.contactPhone.trim();

    await this.prisma.$executeRaw`
      UPDATE "restaurants"
      SET "contactPhone" = ${cleanedPhone}, "updatedAt" = NOW()
      WHERE "id" = ${restaurant.id}
    `;

    await this.redis.del(`menu:${restaurant.slug}`);

    return {
      id: restaurant.id,
      name: restaurant.name,
      slug: restaurant.slug,
      contactPhone: cleanedPhone,
      currency: restaurant.currency || 'INR',
      taxGstPercentage: Number(restaurant.taxGstPercentage),
    };
  }
}
