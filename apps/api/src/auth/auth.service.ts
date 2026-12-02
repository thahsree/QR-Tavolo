import {
  Injectable,
  UnauthorizedException,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../common/prisma.service';
import { RedisService } from '../common/redis.service';
import { resolveRestaurantContactPhone } from '../common/restaurant-contact';
import {
  StaffLoginDto,
  SendOtpDto,
  VerifyOtpDto,
  UserRole,
} from '@tavolo/shared-types';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly redis: RedisService,
  ) { }

  private normalizePhone(phone: string): {
    normalized: string;
    raw: string;
    withoutCountry: string;
  } {
    const clean = phone.trim().replace(/[\s\-\(\)]/g, '');
    const digits = clean.replace(/^\+/, '');
    let withoutCountry = digits;
    if (digits.startsWith('91') && digits.length > 10) {
      withoutCountry = digits.slice(2);
    }
    const normalized = `+91${withoutCountry}`;
    return { normalized, raw: clean, withoutCountry };
  }

  /**
   * Request OTP for phone login (Staff & Owners)
   */
  async sendOtp(dto: SendOtpDto) {
    const { normalized, raw, withoutCountry } = this.normalizePhone(dto.phone);

    // Look for user in database
    const user = await this.prisma.user.findFirst({
      where: {
        OR: [
          { phone: normalized },
          { phone: raw },
          { phone: withoutCountry },
          { phone: `+${withoutCountry}` },
        ],
        isActive: true,
      },
      include: { restaurant: true },
    });

    if (!user) {
      throw new NotFoundException(
        `Phone number ${dto.phone} is not registered. Please contact your restaurant owner to register.`,
      );
    }

    // Default demo OTP is 1234
    const generatedOtp = '1234';
    await this.redis.set(`otp:${normalized}`, generatedOtp, 300); // 5 min TTL

    this.logger.log(`OTP generated for ${normalized}: ${generatedOtp}`);

    return {
      success: true,
      message: 'OTP sent successfully to registered phone',
      phone: normalized,
      expiresInSeconds: 300,
      demoOtp: generatedOtp,
    };
  }

  /**
   * Verify OTP and return session JWT
   */
  async verifyOtp(dto: VerifyOtpDto) {
    const { normalized, raw, withoutCountry } = this.normalizePhone(dto.phone);

    // Verify OTP from Redis or allow demo OTP 1234
    const storedOtp = await this.redis.get(`otp:${normalized}`);
    const isOtpValid = dto.otp === '1234' || (storedOtp && storedOtp === dto.otp);

    if (!isOtpValid) {
      throw new UnauthorizedException('Invalid or expired OTP. Please try again.');
    }

    // Find registered user in DB
    const user = await this.prisma.user.findFirst({
      where: {
        OR: [
          { phone: normalized },
          { phone: raw },
          { phone: withoutCountry },
          { phone: `+${withoutCountry}` },
        ],
        isActive: true,
      },
      include: { restaurant: true },
    });

    if (!user) {
      throw new NotFoundException(
        `User associated with ${dto.phone} was not found or is deactivated.`,
      );
    }

    // Clear OTP after successful verification
    await this.redis.del(`otp:${normalized}`);

    const payload = {
      sub: user.id,
      phone: user.phone,
      role: user.role,
      restaurantId: user.restaurantId,
      restaurantName: user.restaurant?.name || "The Fisherman's Wharf",
      restaurantSlug: user.restaurant?.slug || 'wharf',
    };

    const restaurantContactPhone = await resolveRestaurantContactPhone(
      this.prisma,
      user.restaurant,
    );

    return {
      accessToken: this.jwtService.sign(payload),
      user: {
        id: user.id,
        name: user.name,
        phone: user.phone,
        role: user.role,
        restaurantId: user.restaurantId,
        restaurantName: user.restaurant?.name || "The Fisherman's Wharf",
        restaurantSlug: user.restaurant?.slug || 'wharf',
        restaurantCurrency: user.restaurant?.currency || 'INR',
        restaurantTaxPercentage: Number(user.restaurant?.taxGstPercentage ?? 5),
        restaurantContactPhone: restaurantContactPhone || user.phone,
      },
    };
  }

  /**
   * Legacy PIN Login for backwards compatibility
   */
  async staffLogin(dto: StaffLoginDto) {
    const restaurant = await this.prisma.restaurant.findUnique({
      where: { slug: dto.restaurantSlug },
    });
    if (!restaurant) {
      throw new NotFoundException(`Restaurant "${dto.restaurantSlug}" not found`);
    }

    const user = await this.prisma.user.findFirst({
      where: {
        restaurantId: restaurant.id,
        pinHash: dto.pinOrCode,
        isActive: true,
      },
    });

    if (!user) {
      throw new UnauthorizedException('Invalid PIN or credentials');
    }

    const payload = {
      sub: user.id,
      restaurantId: restaurant.id,
      restaurantSlug: restaurant.slug,
      role: user.role,
      name: user.name,
    };

    return {
      accessToken: this.jwtService.sign(payload),
      user: {
        id: user.id,
        name: user.name,
        role: user.role,
        restaurantId: restaurant.id,
        restaurantName: restaurant.name,
        restaurantSlug: restaurant.slug,
      },
    };
  }
}
