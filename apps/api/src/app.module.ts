import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PrismaService } from './common/prisma.service';
import { RedisService } from './common/redis.service';
import { QrCryptoService } from './common/qr-crypto.service';
import { WhatsappOtpService } from './common/whatsapp-otp.service';
import { HealthController } from './common/health.controller';
import { RealtimeGateway } from './realtime/realtime.gateway';

import { OrdersController } from './orders/orders.controller';
import { OrdersService } from './orders/orders.service';

import { MenuController } from './menu/menu.controller';
import { MenuService } from './menu/menu.service';

import { TablesController } from './tables/tables.controller';
import { TablesService } from './tables/tables.service';

import { ServiceRequestsController } from './service-requests/service-requests.controller';
import { ServiceRequestsService } from './service-requests/service-requests.service';

import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';

import { StaffController } from './staff/staff.controller';
import { StaffService } from './staff/staff.service';

import { RestaurantsController } from './restaurants/restaurants.controller';
import { RestaurantsService } from './restaurants/restaurants.service';

import { PlatformAdminController } from './platform-admin/platform-admin.controller';
import { PlatformAdminService } from './platform-admin/platform-admin.service';
import { PlatformAdminGuard } from './platform-admin/platform-admin.guard';

@Module({
  imports: [
    JwtModule.register({
      secret: process.env.JWT_SECRET || 'qr-tavolo-super-secret-jwt-key-2026',
      signOptions: { expiresIn: '7d' },
    }),
  ],
  controllers: [
    HealthController,
    OrdersController,
    MenuController,
    TablesController,
    ServiceRequestsController,
    AuthController,
    StaffController,
    RestaurantsController,
    PlatformAdminController,
  ],
  providers: [
    PrismaService,
    RedisService,
    QrCryptoService,
    WhatsappOtpService,
    RealtimeGateway,
    OrdersService,
    MenuService,
    TablesService,
    ServiceRequestsService,
    AuthService,
    StaffService,
    RestaurantsService,
    PlatformAdminService,
    PlatformAdminGuard,
  ],
})
export class AppModule {}
