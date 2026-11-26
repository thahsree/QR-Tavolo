import { Controller, Post, Body, Patch, Param, Get, Query, Headers, BadRequestException } from '@nestjs/common';
import { OrdersService } from './orders.service';
import { CreateOrderSchema, UpdateOrderStatusSchema } from '@tavolo/shared-types';

@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) { }

  @Post()
  async createOrder(
    @Body() body: any,
    @Headers('idempotency-key') idempotencyHeader?: string,
  ) {
    const payload = {
      ...body,
      idempotencyKey: idempotencyHeader || body.idempotencyKey,
    };

    const parseResult = CreateOrderSchema.safeParse(payload);
    if (!parseResult.success) {
      throw new BadRequestException(parseResult.error.format());
    }

    return this.ordersService.createOrder(parseResult.data);
  }

  @Post('pos')
  async createPosOrder(@Body() body: any) {
    if (!body?.tableId || !Array.isArray(body?.items) || body.items.length === 0) {
      throw new BadRequestException('tableId and non-empty items array are required');
    }
    return this.ordersService.createPosOrder(body);
  }

  @Patch(':id/status')
  async updateStatus(
    @Param('id') id: string,
    @Body() body: any,
  ) {
    const parseResult = UpdateOrderStatusSchema.safeParse(body);
    if (!parseResult.success) {
      throw new BadRequestException(parseResult.error.format());
    }

    return this.ordersService.updateOrderStatus(id, parseResult.data);
  }

  @Get('live')
  async getLiveOrders(@Query('restaurantId') restaurantId ?: string) {
      return this.ordersService.getLiveOrders(restaurantId);
    }

    @Get()
    async getAllOrders(@Query('restaurantId') restaurantId ?: string) {
      return this.ordersService.getAllOrders(restaurantId);
    }
  }
