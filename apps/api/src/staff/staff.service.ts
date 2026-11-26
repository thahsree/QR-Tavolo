import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../common/prisma.service';
import {
  CreateStaffDto,
  UpdateStaffDto,
} from '@tavolo/shared-types';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

@Injectable()
export class StaffService {
  private readonly logger = new Logger(StaffService.name);

  constructor(private readonly prisma: PrismaService) { }

  private normalizePhone(phone: string): string {
    const clean = phone.trim().replace(/[\s\-\(\)]/g, '');
    const digits = clean.replace(/^\+/, '');
    const withoutCountry = digits.startsWith('91') && digits.length > 10 ? digits.slice(2) : digits;
    return `+91${withoutCountry}`;
  }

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

  async getStaff(restaurantId?: string) {
      const resolvedId = await this.resolveRestaurantId(restaurantId);
      if (!resolvedId) return [];

    return this.prisma.user.findMany({
      where: {
        restaurantId: resolvedId,
        isActive: true,
      },
      select: {
        id: true,
        restaurantId: true,
        name: true,
        phone: true,
        role: true,
        isActive: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createStaff(dto: CreateStaffDto) {
    const normalizedPhone = this.normalizePhone(dto.phone);
    const targetRestaurantId = await this.resolveRestaurantId(dto.restaurantId);
    if (!targetRestaurantId) {
      throw new NotFoundException('Restaurant not found');
    }

      const existingUser = await this.prisma.user.findFirst({
        where: { phone: normalizedPhone },
      });

        if (existingUser) {
          if (existingUser.isActive) {
            throw new BadRequestException(
              `Staff member with phone ${normalizedPhone} is already registered (${existingUser.name} - ${existingUser.role}).`,
            );
          }

            return this.prisma.user.update({
              where: { id: existingUser.id },
              data: {
                name: dto.name.trim(),
                role: dto.role,
                restaurantId: targetRestaurantId,
                isActive: true,
              },
              select: {
                id: true,
                restaurantId: true,
                name: true,
                phone: true,
                role: true,
                isActive: true,
                createdAt: true,
              },
            });
          }

          return this.prisma.user.create({
            data: {
              restaurantId: targetRestaurantId,
              name: dto.name.trim(),
              phone: normalizedPhone,
              role: dto.role,
              isActive: true,
            },
            select: {
              id: true,
              restaurantId: true,
              name: true,
              phone: true,
              role: true,
              isActive: true,
              createdAt: true,
            },
          });
        }

  async deleteStaff(id: string) {
            const existing = await this.prisma.user.findUnique({ where: { id } });
            if (!existing) {
              throw new NotFoundException(`Staff member with ID ${id} not found.`);
            }

            await this.prisma.user.update({
              where: { id },
              data: { isActive: false },
            });

            return { success: true, message: 'Staff member deactivated successfully', id };
          }

  async updateStaff(id: string, dto: UpdateStaffDto) {
              const existing = await this.prisma.user.findUnique({ where: { id } });
              if (!existing) {
                throw new NotFoundException(`Staff member with ID ${id} not found.`);
              }

              return this.prisma.user.update({
                where: { id },
                data: {
                  ...(dto.name && { name: dto.name.trim() }),
                  ...(dto.role && { role: dto.role }),
                  ...(dto.isActive !== undefined && { isActive: dto.isActive }),
                },
                select: {
                  id: true,
                  restaurantId: true,
                  name: true,
                  phone: true,
                  role: true,
                  isActive: true,
                  createdAt: true,
                },
              });
            }
          }
