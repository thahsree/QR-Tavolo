import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { PlatformAdminGuard } from './platform-admin.guard';
import { PlatformAdminService } from './platform-admin.service';

@Controller('platform-admin')
@UseGuards(PlatformAdminGuard)
export class PlatformAdminController {
  constructor(private readonly platformAdminService: PlatformAdminService) {}

  @Get('overview')
  getOverview() {
    return this.platformAdminService.getOverview();
  }

  @Get('tenants')
  listTenants(
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('moduleType') moduleType?: string,
  ) {
    return this.platformAdminService.listTenants(search, status, moduleType);
  }

  @Post('tenants')
  createTenant(@Body() body: any, @Req() req: any) {
    return this.platformAdminService.createTenant(body, req.platformAdmin?.sub);
  }

  @Patch('tenants/:id/status')
  updateTenantStatus(
    @Param('id') id: string,
    @Body() body: { status: 'ACTIVE' | 'SUSPENDED' | 'TRIALING' | 'PAST_DUE' },
    @Req() req: any,
  ) {
    return this.platformAdminService.updateTenantStatus(
      id,
      body.status,
      req.platformAdmin?.sub,
    );
  }

  @Post('tenants/:id/extend-trial')
  extendTenantTrial(
    @Param('id') id: string,
    @Body() body: { days: number },
    @Req() req: any,
  ) {
    return this.platformAdminService.extendTenantTrial(
      id,
      Number(body.days || 14),
      req.platformAdmin?.sub,
    );
  }

  @Patch('tenants/:id/owner-phone')
  updateOwnerPhone(
    @Param('id') id: string,
    @Body() body: { phone: string },
    @Req() req: any,
  ) {
    return this.platformAdminService.updateOwnerPhone(
      id,
      body.phone,
      req.platformAdmin?.sub,
    );
  }

  @Post('tenants/:id/whatsapp-credits')
  adjustWhatsappCredits(
    @Param('id') id: string,
    @Body() body: { delta: number; reason: string },
    @Req() req: any,
  ) {
    return this.platformAdminService.adjustWhatsappCredits(
      id,
      Number(body.delta),
      body.reason,
      req.platformAdmin?.sub,
    );
  }

  @Patch('tenants/:id/plan')
  updateTenantPlan(
    @Param('id') id: string,
    @Body() body: { planCode: string; billingCycle: 'MONTHLY' | 'ANNUAL' },
    @Req() req: any,
  ) {
    return this.platformAdminService.updateTenantPlan(
      id,
      body.planCode,
      body.billingCycle || 'MONTHLY',
      req.platformAdmin?.sub,
    );
  }

  @Patch('tenants/:id/features')
  toggleTenantFeature(
    @Param('id') id: string,
    @Body() body: { featureKey: string; enabled: boolean },
    @Req() req: any,
  ) {
    return this.platformAdminService.toggleTenantFeature(
      id,
      body.featureKey,
      Boolean(body.enabled),
      req.platformAdmin?.sub,
    );
  }

  @Post('tenants/:id/impersonate')
  impersonateOwner(@Param('id') id: string, @Req() req: any) {
    return this.platformAdminService.impersonateOwner(id, req.platformAdmin?.sub);
  }

  @Get('plans')
  listPlans() {
    return this.platformAdminService.listPlans();
  }

  @Post('plans')
  upsertPlan(@Body() body: any) {
    return this.platformAdminService.upsertPlan(body);
  }

  @Get('invoices')
  listInvoices() {
    return this.platformAdminService.listInvoices();
  }

  @Patch('invoices/:id/status')
  updateInvoiceStatus(
    @Param('id') id: string,
    @Body() body: { status: 'PAID' | 'OPEN' | 'FAILED' | 'VOID' },
    @Req() req: any,
  ) {
    return this.platformAdminService.updateInvoiceStatus(
      id,
      body.status,
      req.platformAdmin?.sub,
    );
  }

  @Get('whatsapp/overview')
  getWhatsappOverview() {
    return this.platformAdminService.getWhatsappOverview();
  }

  @Post('whatsapp/templates')
  createWhatsappTemplate(@Body() body: any) {
    return this.platformAdminService.createWhatsappTemplate(body);
  }

  @Post('whatsapp/campaigns')
  launchWhatsappCampaign(@Body() body: any, @Req() req: any) {
    return this.platformAdminService.launchWhatsappCampaign(
      body,
      req.platformAdmin?.sub,
    );
  }

  @Get('whatsapp/campaigns/:id/logs')
  getCampaignLogs(@Param('id') id: string) {
    return this.platformAdminService.getCampaignLogs(id);
  }

  @Post('whatsapp/opt-out')
  recordOptOut(@Body() body: { phone: string }) {
    return this.platformAdminService.recordOptOut(body.phone);
  }

  @Get('system/health')
  getSystemHealth(@Query('action') action?: string) {
    return this.platformAdminService.getSystemHealth(action);
  }

  @Post('system/admins')
  addPlatformAdmin(@Body() body: { name: string; phone: string }, @Req() req: any) {
    return this.platformAdminService.addPlatformAdmin(
      body.name,
      body.phone,
      req.platformAdmin?.sub,
    );
  }
}
