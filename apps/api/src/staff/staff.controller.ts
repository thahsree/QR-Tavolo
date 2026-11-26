import {
  Controller,
  Get,
  Post,
  Delete,
  Patch,
  Body,
  Param,
  Query,
  BadRequestException,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { StaffService } from './staff.service';
import {
  CreateStaffSchema,
  UpdateStaffSchema,
} from '@tavolo/shared-types';

@Controller('staff')
export class StaffController {
  constructor(private readonly staffService: StaffService) {}

  @Get()
  async getStaff(@Query('restaurantId') restaurantId?: string) {
    return this.staffService.getStaff(restaurantId);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async createStaff(@Body() body: any) {
    const parseResult = CreateStaffSchema.safeParse(body);
    if (!parseResult.success) {
      throw new BadRequestException(parseResult.error.format());
    }
    return this.staffService.createStaff(parseResult.data);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async deleteStaff(@Param('id') id: string) {
    return this.staffService.deleteStaff(id);
  }

  @Patch(':id')
  @HttpCode(HttpStatus.OK)
  async updateStaff(@Param('id') id: string, @Body() body: any) {
    const parseResult = UpdateStaffSchema.safeParse(body);
    if (!parseResult.success) {
      throw new BadRequestException(parseResult.error.format());
    }
    return this.staffService.updateStaff(id, parseResult.data);
  }
}
