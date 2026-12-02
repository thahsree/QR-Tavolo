import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import { RedisService } from '../common/redis.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { resolveRestaurantContactPhone } from '../common/restaurant-contact';

@Injectable()
export class MenuService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly realtime: RealtimeGateway,
  ) {}

  async getMenuBySlug(restaurantSlug: string) {
    const cacheKey = `menu:${restaurantSlug}`;
    const cached = await this.redis.get(cacheKey);
    if (cached) {
      const parsed = JSON.parse(cached);
      if (parsed?.restaurant && 'contactPhone' in parsed.restaurant) {
        return parsed;
      }
    }

    let restaurant = await this.prisma.restaurant.findUnique({
      where: { slug: restaurantSlug },
      include: {
        menuCategories: {
          where: { isActive: true },
          orderBy: { sortOrder: 'asc' },
          include: {
            items: {
              where: { isActive: true },
              include: {
                variants: true,
                modifierGroups: {
                  include: { modifiers: true },
                },
              },
              orderBy: { createdAt: 'desc' },
            },
          },
        },
      },
    });

    if (!restaurant) {
      restaurant = await this.prisma.restaurant.findFirst({
        where: { isActive: true },
        include: {
          menuCategories: {
            where: { isActive: true },
            orderBy: { sortOrder: 'asc' },
            include: {
              items: {
                where: { isActive: true },
                include: {
                  variants: true,
                  modifierGroups: {
                    include: { modifiers: true },
                  },
                },
                orderBy: { createdAt: 'desc' },
              },
            },
          },
        },
      });
    }

    if (!restaurant) {
      throw new NotFoundException(`Restaurant "${restaurantSlug}" not found`);
    }

    const contactPhone = await resolveRestaurantContactPhone(this.prisma, restaurant);

    const response = {
      restaurant: {
        id: restaurant.id,
        name: restaurant.name,
        slug: restaurant.slug,
        contactPhone,
        brandPrimaryColor: restaurant.brandPrimaryColor,
        currency: restaurant.currency || 'INR',
        taxGstPercentage: Number(restaurant.taxGstPercentage),
      },
      categories: restaurant.menuCategories.map((c) => ({
        id: c.id,
        name: c.name,
        items: c.items.map((i) => ({
          ...i,
          basePricePaise: Number(i.basePricePaise),
          basePrice: Number(i.basePricePaise) / 100,
          price: Number(i.basePricePaise) / 100,
          variants: i.variants.map((v) => ({
            ...v,
            priceDeltaPaise: Number(v.priceDeltaPaise),
          })),
          modifierGroups: i.modifierGroups.map((g) => ({
            ...g,
            modifiers: g.modifiers.map((m) => ({
              ...m,
              priceDeltaPaise: Number(m.priceDeltaPaise),
            })),
          })),
        })),
      })),
    };

    // Cache in Redis for 10 minutes (invalidated instantly on stock toggle)
    await this.redis.set(cacheKey, JSON.stringify(response), 600);

    return response;
  }

  async toggleItemAvailability(menuItemId: string, isAvailable: boolean) {
    const item = await this.prisma.menuItem.findUnique({
      where: { id: menuItemId },
      include: { restaurant: true },
    });
    if (!item) {
      throw new NotFoundException('Menu item not found');
    }

    const updated = await this.prisma.menuItem.update({
      where: { id: menuItemId },
      data: { isAvailable },
    });

    // Invalidate Redis Edge Cache
    await this.redis.del(`menu:${item.restaurant.slug}`);

    // Broadcast instant sold-out to open diner sessions
    this.realtime.broadcastItemAvailability(item.restaurantId, menuItemId, isAvailable);

    return {
      id: updated.id,
      name: updated.name,
      isAvailable: updated.isAvailable,
    };
  }

  async createMenuItem(data: {
    restaurantId?: string;
    restaurantSlug?: string;
    name: string;
    description?: string;
    categoryName: string;
    price: number;
    isVeg?: boolean;
    imageUrl?: string;
  }) {
    let restaurant = null;
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data.restaurantId || '');
    if (isUuid && data.restaurantId) {
      restaurant = await this.prisma.restaurant.findUnique({ where: { id: data.restaurantId } });
    }
    if (!restaurant && data.restaurantSlug) {
      restaurant = await this.prisma.restaurant.findUnique({ where: { slug: data.restaurantSlug } });
    }
    if (!restaurant) {
      restaurant = await this.prisma.restaurant.findFirst({ where: { isActive: true } })
        || await this.prisma.restaurant.findFirst();
    }

    if (!restaurant) {
      throw new NotFoundException('Restaurant not found');
    }

    const cleanCategory = data.categoryName.trim() || 'Uncategorized';
    const cleanName = data.name.trim();

    // Upsert active Category
    let category = await this.prisma.menuCategory.findFirst({
      where: {
        restaurantId: restaurant.id,
        name: { equals: cleanCategory, mode: 'insensitive' },
      },
    });

    if (!category) {
      category = await this.prisma.menuCategory.create({
        data: {
          restaurantId: restaurant.id,
          name: cleanCategory,
          isActive: true,
        },
      });
    } else if (!category.isActive) {
      category = await this.prisma.menuCategory.update({
        where: { id: category.id },
        data: { isActive: true },
      });
    }

    // Convert INR to Paise (BigInt)
    const basePricePaise = BigInt(Math.round(data.price * 100));

    const item = await this.prisma.menuItem.create({
      data: {
        restaurantId: restaurant.id,
        categoryId: category.id,
        name: cleanName,
        description: data.description || '',
        basePricePaise,
        isVeg: data.isVeg ?? false,
        isAvailable: true,
        imageUrl: data.imageUrl,
      },
    });

    // Invalidate menu cache
    await this.redis.del(`menu:${restaurant.slug}`);
    if (data.restaurantSlug && data.restaurantSlug !== restaurant.slug) {
      await this.redis.del(`menu:${data.restaurantSlug}`);
    }

    return {
      id: item.id,
      name: item.name,
      price: data.price,
      basePricePaise: Number(item.basePricePaise),
      category: category.name,
      categoryId: category.id,
      isVeg: item.isVeg,
      isAvailable: item.isAvailable,
      imageUrl: item.imageUrl,
    };
  }

  async updateMenuItem(
    menuItemId: string,
    data: {
      name?: string;
      description?: string;
      categoryName?: string;
      price?: number;
      isVeg?: boolean;
      isAvailable?: boolean;
      imageUrl?: string | null;
    },
  ) {
    const existing = await this.prisma.menuItem.findUnique({
      where: { id: menuItemId },
      include: { restaurant: true, category: true },
    });

    if (!existing || !existing.isActive) {
      throw new NotFoundException('Menu item not found');
    }

    let category = existing.category;
    if (data.categoryName && data.categoryName.trim()) {
      const cleanCat = data.categoryName.trim();
      let matched = await this.prisma.menuCategory.findFirst({
        where: {
          restaurantId: existing.restaurantId,
          name: { equals: cleanCat, mode: 'insensitive' },
        },
      });
      if (!matched) {
        matched = await this.prisma.menuCategory.create({
          data: {
            restaurantId: existing.restaurantId,
            name: cleanCat,
            isActive: true,
          },
        });
      } else if (!matched.isActive) {
        matched = await this.prisma.menuCategory.update({
          where: { id: matched.id },
          data: { isActive: true },
        });
      }
      category = matched;
    }

    const updated = await this.prisma.menuItem.update({
      where: { id: menuItemId },
      data: {
        name: data.name !== undefined ? data.name.trim() : undefined,
        description: data.description,
        categoryId: category.id,
        basePricePaise:
          data.price !== undefined ? BigInt(Math.round(data.price * 100)) : undefined,
        isVeg: data.isVeg,
        isAvailable: data.isAvailable,
        imageUrl: data.imageUrl !== undefined ? data.imageUrl : undefined,
      },
    });

    await this.redis.del(`menu:${existing.restaurant.slug}`);

    return {
      id: updated.id,
      name: updated.name,
      price: Number(updated.basePricePaise) / 100,
      basePricePaise: Number(updated.basePricePaise),
      category: category.name,
      categoryId: category.id,
      isVeg: updated.isVeg,
      isAvailable: updated.isAvailable,
      imageUrl: updated.imageUrl,
    };
  }

  async deleteMenuItem(menuItemId: string) {
    const existing = await this.prisma.menuItem.findUnique({
      where: { id: menuItemId },
      include: {
        restaurant: true,
        _count: { select: { orderItems: true } },
      },
    });

    if (!existing || !existing.isActive) {
      throw new NotFoundException('Menu item not found');
    }

    if (existing._count.orderItems > 0) {
      await this.prisma.menuItem.update({
        where: { id: menuItemId },
        data: { isActive: false, isAvailable: false },
      });
    } else {
      await this.prisma.menuItem.delete({
        where: { id: menuItemId },
      });
    }

    await this.redis.del(`menu:${existing.restaurant.slug}`);

    return {
      success: true,
      id: menuItemId,
      message: `"${existing.name}" deleted from menu`,
    };
  }
}
