import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Query,
  Body,
  BadRequestException,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { TablesService } from './tables.service';
import {
  CreateTableSchema,
  UpdateTableSchema,
  SendRoomWhatsappOtpSchema,
  VerifyRoomWhatsappOtpSchema,
} from '@tavolo/shared-types';

@Controller('tables')
export class TablesController {
  constructor(private readonly tablesService: TablesService) {}

  @Get('verify')
  async verifyTable(
    @Query('slug') slug: string,
    @Query('token') token: string,
  ) {
    if (!slug || !token) {
      throw new BadRequestException('Restaurant slug and QR token are required');
    }
    return this.tablesService.verifyTableAccess(slug, token);
  }

  @Get()
  async getTables(
    @Query('restaurantId') restaurantId?: string,
    @Query('restaurantSlug') restaurantSlug?: string,
  ) {
    return this.tablesService.getAllTablesForRestaurant(restaurantId, restaurantSlug);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async createTable(@Body() body: any) {
    const parseResult = CreateTableSchema.safeParse(body);
    if (!parseResult.success) {
      throw new BadRequestException(parseResult.error.format());
    }
    return this.tablesService.createTable(parseResult.data);
  }

  @Patch(':id')
  @HttpCode(HttpStatus.OK)
  async updateTable(@Param('id') id: string, @Body() body: any) {
    const parseResult = UpdateTableSchema.safeParse(body);
    if (!parseResult.success) {
      throw new BadRequestException(parseResult.error.format());
    }
    return this.tablesService.updateTable(id, parseResult.data);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async deleteTable(@Param('id') id: string) {
    return this.tablesService.deleteTable(id);
  }

  @Post(':id/regenerate-qr')
  async regenerateQr(
    @Param('id') tableId: string,
    @Query('restaurantId') restaurantId?: string,
  ) {
    return this.tablesService.regenerateTableQR(restaurantId || '', tableId);
  }

  @Post(':id/settle')
  @HttpCode(HttpStatus.OK)
  async settleTable(@Param('id') tableId: string, @Body() body: any) {
    return this.tablesService.settleTable(tableId, {
      amountPaise: Number(body?.amountPaise || 0),
      method: body?.method,
    });
  }

  @Post('room-otp/send')
  @HttpCode(HttpStatus.OK)
  async sendRoomWhatsappOtp(@Body() body: any) {
    const parseResult = SendRoomWhatsappOtpSchema.safeParse(body);
    if (!parseResult.success) {
      throw new BadRequestException(parseResult.error.format());
    }
    return this.tablesService.sendRoomWhatsappOtp(parseResult.data);
  }

  @Post('room-otp/verify')
  @HttpCode(HttpStatus.OK)
  async verifyRoomWhatsappOtp(@Body() body: any) {
    const parseResult = VerifyRoomWhatsappOtpSchema.safeParse(body);
    if (!parseResult.success) {
      throw new BadRequestException(parseResult.error.format());
    }
    return this.tablesService.verifyRoomWhatsappOtp(parseResult.data);
  }
}
