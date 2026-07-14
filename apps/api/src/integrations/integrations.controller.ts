import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { IntegrationsService } from './integrations.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { IntegrationProvider } from '@cade/db';
import { fiscalReceiptSchema, oplatiPaymentSchema } from '@cade/shared';

@ApiTags('integrations')
@ApiBearerAuth()
@Controller('integrations')
export class IntegrationsController {
  constructor(private integrations: IntegrationsService) {}

  @Get()
  @RequirePermissions('integrations:write')
  getConfigs(@CurrentUser('organizationId') orgId: string) {
    return this.integrations.getConfigs(orgId);
  }

  @Post('fiscal/receipt')
  @RequirePermissions('orders:write')
  fiscalReceipt(@CurrentUser('organizationId') orgId: string, @Body() body: unknown) {
    const dto = fiscalReceiptSchema.parse(body);
    return this.integrations.fiscalReceipt(orgId, dto.orderId, dto.paymentId);
  }

  @Post('oplati/payment')
  @RequirePermissions('orders:write')
  oplatiPayment(@CurrentUser('organizationId') orgId: string, @Body() body: unknown) {
    const dto = oplatiPaymentSchema.parse(body);
    return this.integrations.createOplatiPayment(orgId, dto.orderId);
  }

  @Post('sms/otp')
  @RequirePermissions('org:write')
  sendOtp(@CurrentUser('organizationId') orgId: string, @Body() body: { phone: string }) {
    return this.integrations.sendSmsOtp(orgId, body.phone);
  }

  @Post('sms/verify')
  verifyOtp(
    @CurrentUser('organizationId') orgId: string,
    @Body() body: { phone: string; code: string },
  ) {
    return this.integrations.verifySmsOtp(orgId, body.phone, body.code);
  }

  @Get('1c/export')
  @RequirePermissions('reports:read')
  exportOneC(
    @CurrentUser('organizationId') orgId: string,
    @Query('from') from: string,
    @Query('to') to: string,
    @Query('warehouseId') warehouseId?: string,
  ) {
    return this.integrations.exportOneC(orgId, from, to, warehouseId);
  }

  @Post(':provider')
  @RequirePermissions('integrations:write')
  upsertConfig(
    @CurrentUser('organizationId') orgId: string,
    @Param('provider') provider: IntegrationProvider,
    @Body() body: { config: Record<string, unknown>; isActive?: boolean },
  ) {
    return this.integrations.upsertConfig(orgId, provider, body.config, body.isActive);
  }
}
