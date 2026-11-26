import { Controller, Get, Post, Patch, Delete, Param, Body, BadRequestException } from '@nestjs/common';
import { MenuService } from './menu.service';
import { ToggleAvailabilitySchema, CreateMenuItemSchema, UpdateMenuItemSchema } from '@tavolo/shared-types';

@Controller('menu')
export class MenuController {
  constructor(private readonly menuService: MenuService) {}

  @Get(':restaurantSlug')
  async getMenu(@Param('restaurantSlug') restaurantSlug: string) {
    return this.menuService.getMenuBySlug(restaurantSlug);
  }

  @Post('items')
  async createItem(@Body() body: any) {
    const parseResult = CreateMenuItemSchema.safeParse(body);
    if (!parseResult.success) {
      throw new BadRequestException(parseResult.error.format());
    }
    return this.menuService.createMenuItem(parseResult.data);
  }

  @Patch('items/:id')
  async updateItem(
    @Param('id') id: string,
    @Body() body: any,
  ) {
    const parseResult = UpdateMenuItemSchema.safeParse(body);
    if (!parseResult.success) {
      throw new BadRequestException(parseResult.error.format());
    }
    return this.menuService.updateMenuItem(id, parseResult.data);
  }

  @Delete('items/:id')
  async deleteItem(@Param('id') id: string) {
    return this.menuService.deleteMenuItem(id);
  }

  @Patch('items/:id/availability')
  async toggleAvailability(
    @Param('id') id: string,
    @Body() body: any,
  ) {
    const parseResult = ToggleAvailabilitySchema.safeParse(body);
    if (!parseResult.success) {
      throw new BadRequestException(parseResult.error.format());
    }

    return this.menuService.toggleItemAvailability(id, parseResult.data.isAvailable);
  }
}
