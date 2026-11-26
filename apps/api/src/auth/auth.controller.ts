import {
  Controller,
  Post,
  Body,
  BadRequestException,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { AuthService } from './auth.service';
import {
  StaffLoginSchema,
  SendOtpSchema,
  VerifyOtpSchema,
} from '@tavolo/shared-types';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('send-otp')
  @HttpCode(HttpStatus.OK)
  async sendOtp(@Body() body: any) {
    const parseResult = SendOtpSchema.safeParse(body);
    if (!parseResult.success) {
      throw new BadRequestException(parseResult.error.format());
    }
    return this.authService.sendOtp(parseResult.data);
  }

  @Post('verify-otp')
  @HttpCode(HttpStatus.OK)
  async verifyOtp(@Body() body: any) {
    const parseResult = VerifyOtpSchema.safeParse(body);
    if (!parseResult.success) {
      throw new BadRequestException(parseResult.error.format());
    }
    return this.authService.verifyOtp(parseResult.data);
  }

  @Post('staff-login')
  @HttpCode(HttpStatus.OK)
  async staffLogin(@Body() body: any) {
    const parseResult = StaffLoginSchema.safeParse(body);
    if (!parseResult.success) {
      throw new BadRequestException(parseResult.error.format());
    }
    return this.authService.staffLogin(parseResult.data);
  }
}
