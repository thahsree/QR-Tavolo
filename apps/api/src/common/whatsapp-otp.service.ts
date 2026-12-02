import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import * as crypto from 'crypto';
import { RedisService } from './redis.service';

export interface SendWhatsappOtpResult {
  success: true;
  deliveryMode: 'WHATSAPP_CLOUD' | 'DUMMY';
  phone: string;
  expiresInSeconds: number;
  message: string;
  demoOtp?: string;
}

@Injectable()
export class WhatsappOtpService {
  private readonly logger = new Logger(WhatsappOtpService.name);
  private readonly otpTtlSeconds = 300;

  constructor(private readonly redis: RedisService) {}

  normalizePhone(rawPhone: string): string {
    const cleaned = rawPhone.trim().replace(/[\s\-.()]/g, '');
    const digitsOnly = cleaned.replace(/\D/g, '');

    let e164 = '';
    if (cleaned.startsWith('+')) {
      e164 = `+${digitsOnly}`;
    } else if (cleaned.startsWith('00') && digitsOnly.length > 4) {
      e164 = `+${digitsOnly.slice(2)}`;
    } else if (digitsOnly.length === 10) {
      // Default 10-digit local numbers to India (+91), while supporting full international E.164 inputs
      e164 = `+91${digitsOnly}`;
    } else {
      e164 = `+${digitsOnly}`;
    }

    const finalDigits = e164.slice(1);
    if (finalDigits.length < 10 || finalDigits.length > 15) {
      throw new BadRequestException(
        'Enter a valid mobile number with 10 digits or full country code (e.g. +919820012345).',
      );
    }

    return e164;
  }

  private isCloudConfigured(): boolean {
    if (process.env.WHATSAPP_DUMMY_MODE === 'true') {
      return false;
    }
    return Boolean(
      process.env.WHATSAPP_ACCESS_TOKEN?.trim() &&
        process.env.WHATSAPP_PHONE_NUMBER_ID?.trim(),
    );
  }

  private buildOtpKey(sessionId: string, normalizedPhone: string): string {
    return `room_otp:${sessionId}:${normalizedPhone}`;
  }

  async sendRoomOtp(sessionId: string, rawPhone: string): Promise<SendWhatsappOtpResult> {
    const normalizedPhone = this.normalizePhone(rawPhone);
    const key = this.buildOtpKey(sessionId, normalizedPhone);

    if (!this.isCloudConfigured()) {
      const dummyOtp = '1234';
      await this.redis.set(key, dummyOtp, this.otpTtlSeconds);
      this.logger.log(
        `[WhatsApp Dummy] OTP for session ${sessionId} (${normalizedPhone}): ${dummyOtp}`,
      );
      return {
        success: true,
        deliveryMode: 'DUMMY',
        phone: normalizedPhone,
        expiresInSeconds: this.otpTtlSeconds,
        demoOtp: dummyOtp,
        message: 'Test mode: use WhatsApp verification code 1234.',
      };
    }

    const otp = String(crypto.randomInt(100000, 1000000));
    await this.redis.set(key, otp, this.otpTtlSeconds);

    try {
      await this.dispatchMetaWhatsappTemplate(normalizedPhone, otp);
    } catch (err) {
      await this.redis.del(key);
      throw err;
    }

    return {
      success: true,
      deliveryMode: 'WHATSAPP_CLOUD',
      phone: normalizedPhone,
      expiresInSeconds: this.otpTtlSeconds,
      message: `Verification code sent to WhatsApp (${normalizedPhone}).`,
    };
  }

  async verifyRoomOtp(
    sessionId: string,
    rawPhone: string,
    rawOtp: string,
  ): Promise<string> {
    const normalizedPhone = this.normalizePhone(rawPhone);
    const cleanOtp = rawOtp.trim();
    const key = this.buildOtpKey(sessionId, normalizedPhone);
    const storedOtp = await this.redis.get(key);

    if (!storedOtp) {
      throw new UnauthorizedException(
        'WhatsApp OTP has expired or was not requested. Please tap Send OTP again.',
      );
    }

    if (storedOtp !== cleanOtp) {
      throw new UnauthorizedException('Invalid WhatsApp OTP code. Please try again.');
    }

    await this.redis.del(key);
    return normalizedPhone;
  }

  private async dispatchMetaWhatsappTemplate(
    normalizedPhone: string,
    otp: string,
  ): Promise<void> {
    const accessToken = process.env.WHATSAPP_ACCESS_TOKEN!.trim();
    const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID!.trim();
    const graphVersion = process.env.WHATSAPP_GRAPH_VERSION?.trim() || 'v21.0';
    const templateName =
      process.env.WHATSAPP_OTP_TEMPLATE_NAME?.trim() || 'tavolo_auth_otp';
    const languageCode =
      process.env.WHATSAPP_OTP_TEMPLATE_LANG?.trim() || 'en';

    const recipientDigits = normalizedPhone.replace(/^\+/, '');
    const endpoint = `https://graph.facebook.com/${graphVersion}/${phoneNumberId}/messages`;

    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: recipientDigits,
        type: 'template',
        template: {
          name: templateName,
          language: { code: languageCode },
          components: [
            {
              type: 'body',
              parameters: [{ type: 'text', text: otp }],
            },
            {
              type: 'button',
              sub_type: 'url',
              index: '0',
              parameters: [{ type: 'text', text: otp }],
            },
          ],
        },
      }),
    });

    if (!res.ok) {
      const errorText = await res.text().catch(() => '');
      this.logger.error(
        `Meta WhatsApp Cloud API error (${res.status}): ${errorText}`,
      );
      throw new InternalServerErrorException(
        'Could not deliver WhatsApp OTP right now. Please try again or call the restaurant.',
      );
    }
  }
}
