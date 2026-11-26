import { Injectable } from '@nestjs/common';
import * as crypto from 'crypto';

@Injectable()
export class QrCryptoService {
  private readonly globalSecret = process.env.QR_GLOBAL_SECRET || 'qr-tavolo-secure-salt-2026';

  /**
   * Generates a tamper-proof signed token for a restaurant table
   */
  generateSignedToken(restaurantSlug: string, tableNumber: string, qrVersion: number, tableSalt: string): string {
    const payload = `${restaurantSlug}:${tableNumber}:v${qrVersion}`;
    const hmac = crypto.createHmac('sha256', `${this.globalSecret}:${tableSalt}`);
    hmac.update(payload);
    const signature = hmac.digest('hex').substring(0, 32);
    return `t_${tableNumber}_v${qrVersion}.${signature}`;
  }

  /**
   * Validates if a provided signed token matches the table's current secret salt and version
   */
  verifySignedToken(
    token: string,
    restaurantSlug: string,
    expectedTableNumber: string,
    currentVersion: number,
    tableSalt: string,
  ): boolean {
    const parts = token.split('.');
    if (parts.length !== 2) return false;

    const [header, signature] = parts;
    const expectedHeader = `t_${expectedTableNumber}_v${currentVersion}`;
    if (header !== expectedHeader) return false;

    const payload = `${restaurantSlug}:${expectedTableNumber}:v${currentVersion}`;
    const hmac = crypto.createHmac('sha256', `${this.globalSecret}:${tableSalt}`);
    hmac.update(payload);
    const expectedSignature = hmac.digest('hex').substring(0, 32);

    return crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSignature));
  }
}
