import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Patch,
  Post,
  Query,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiSecurity } from '@nestjs/swagger';
import { DeliveryService } from './delivery.service';
import { CurrentUser, JwtPayload } from '../common/decorators/current-user.decorator';
import { RequirePermissions, Public, ApiKeyAuth } from '../common/decorators/permissions.decorator';
import { createDeliveryOrderSchema, updateDeliveryStatusSchema } from '@cade/shared';

@ApiTags('delivery')
@Controller('delivery')
export class DeliveryController {
  constructor(private delivery: DeliveryService) {}

  @Get()
  @ApiBearerAuth()
  @RequirePermissions('delivery:read')
  findAll(
    @CurrentUser('organizationId') orgId: string,
    @Query('outletId') outletId?: string,
    @Query('status') status?: string,
  ) {
    return this.delivery.findAll(orgId, outletId, status);
  }

  @Post()
  @ApiBearerAuth()
  @RequirePermissions('delivery:write')
  create(@CurrentUser() user: JwtPayload, @Body() body: unknown) {
    return this.delivery.create(
      user.organizationId,
      user.sub,
      createDeliveryOrderSchema.parse(body),
    );
  }

  @Patch(':id/status')
  @ApiBearerAuth()
  @RequirePermissions('delivery:write')
  updateStatus(
    @CurrentUser('organizationId') orgId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.delivery.updateStatus(orgId, id, updateDeliveryStatusSchema.parse(body));
  }

  @Post('api-keys')
  @ApiBearerAuth()
  @RequirePermissions('integrations:write')
  createApiKey(
    @CurrentUser('organizationId') orgId: string,
    @Body() body: { name: string; scopes: string[] },
  ) {
    return this.delivery.createApiKey(orgId, body.name, body.scopes);
  }

  @Post('webhooks')
  @ApiBearerAuth()
  @RequirePermissions('integrations:write')
  createWebhook(
    @CurrentUser('organizationId') orgId: string,
    @Body() body: { url: string; events: string[] },
  ) {
    return this.delivery.createWebhook(orgId, body.url, body.events);
  }

  @Public()
  @ApiKeyAuth()
  @ApiSecurity('api-key')
  @Post('external/orders')
  async externalCreate(
    @Headers('x-api-key') apiKey: string,
    @Body() body: unknown,
  ) {
    const key = await this.delivery.validateApiKey(apiKey);
    if (!key) throw new UnauthorizedException('Invalid API key');

    return this.delivery.create(
      key.organizationId,
      'system',
      createDeliveryOrderSchema.parse(body),
    );
  }
}
