import { Controller, Post, Get, Patch, Body, Param, Query, BadRequestException } from '@nestjs/common';
import { ServiceRequestsService } from './service-requests.service';
import { CreateServiceRequestSchema } from '@tavolo/shared-types';

@Controller('service-requests')
export class ServiceRequestsController {
  constructor(private readonly serviceRequestsService: ServiceRequestsService) { }

  @Post()
  async create(@Body() body: any) {
    const parseResult = CreateServiceRequestSchema.safeParse(body);
    if (!parseResult.success) {
      throw new BadRequestException(parseResult.error.format());
    }
    return this.serviceRequestsService.createRequest(parseResult.data);
  }

  @Get('pending')
  async getPending(@Query('restaurantId') restaurantId ?: string) {
      return this.serviceRequestsService.getPendingRequests(restaurantId);
    }

    @Patch(':id/resolve')
    async resolve(@Param('id') id: string) {
      return this.serviceRequestsService.resolveRequest(id);
    }
  }
