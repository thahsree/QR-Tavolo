import {
  BadRequestException,
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Query,
} from '@nestjs/common';
import { UpdateRestaurantContactSchema } from '@tavolo/shared-types';
import { RestaurantsService } from './restaurants.service';

@Controller('restaurants')
export class RestaurantsController {
  constructor(private readonly restaurantsService: RestaurantsService) {}

  @Get('profile')
  async getProfile(
    @Query('restaurantId') restaurantId?: string,
    @Query('restaurantSlug') restaurantSlug?: string,
  ) {
    return this.restaurantsService.getProfile(restaurantId, restaurantSlug);
  }

  @Patch('contact')
  @HttpCode(HttpStatus.OK)
  async updateContactPhone(@Body() body: any) {
    const parseResult = UpdateRestaurantContactSchema.safeParse(body);
    if (!parseResult.success) {
      throw new BadRequestException(parseResult.error.format());
    }
    return this.restaurantsService.updateContactPhone(parseResult.data);
  }
}
