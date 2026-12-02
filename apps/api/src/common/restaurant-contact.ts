import { UserRole } from '@tavolo/shared-types';
import { PrismaService } from './prisma.service';

/**
 * Resolves the restaurant's public contact phone, falling back to the active
 * primary owner's registered phone until a dedicated restaurant phone is saved.
 */
export async function resolveRestaurantContactPhone(
  prisma: PrismaService,
  restaurant?: { id: string; contactPhone?: string | null } | null,
): Promise<string | null> {
  if (!restaurant?.id) return null;
  let saved = restaurant.contactPhone?.trim();

  // Query live DB column directly so newly added schema field works even before Prisma Client regeneration
  if (!saved) {
    const rows = await prisma.$queryRaw<Array<{ contactPhone: string | null }>>`
      SELECT "contactPhone" FROM "restaurants" WHERE "id" = ${restaurant.id} LIMIT 1
    `;
    saved = rows[0]?.contactPhone?.trim();
  }
  if (saved) return saved;

  const owner = await prisma.user.findFirst({
    where: {
      restaurantId: restaurant.id,
      role: UserRole.OWNER,
      isActive: true,
    },
    orderBy: { createdAt: 'asc' },
    select: { phone: true },
  });
  if (owner?.phone) return owner.phone;

  const secondaryAdmin = await prisma.user.findFirst({
    where: {
      restaurantId: restaurant.id,
      role: UserRole.SECONDARY_ADMIN,
      isActive: true,
    },
    orderBy: { createdAt: 'asc' },
    select: { phone: true },
  });
  return secondaryAdmin?.phone || null;
}
