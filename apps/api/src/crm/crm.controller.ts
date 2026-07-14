import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { CrmService } from './crm.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import {
  adjustBonusSchema,
  upsertCustomerSchema,
  upsertDiscountGroupSchema,
} from '@cade/shared';

@ApiTags('crm')
@ApiBearerAuth()
@Controller('crm')
export class CrmController {
  constructor(private crm: CrmService) {}

  // ─── Discount groups ──────────────────────────────────────────

  @Get('discount-groups')
  @RequirePermissions('reports:read')
  getDiscountGroups(@CurrentUser('organizationId') orgId: string) {
    return this.crm.getDiscountGroups(orgId);
  }

  @Post('discount-groups')
  @RequirePermissions('org:write')
  createDiscountGroup(@CurrentUser('organizationId') orgId: string, @Body() body: unknown) {
    return this.crm.createDiscountGroup(orgId, upsertDiscountGroupSchema.parse(body));
  }

  @Patch('discount-groups/:id')
  @RequirePermissions('org:write')
  updateDiscountGroup(
    @CurrentUser('organizationId') orgId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.crm.updateDiscountGroup(orgId, id, upsertDiscountGroupSchema.parse(body));
  }

  // ─── Customers ────────────────────────────────────────────────

  @Get('customers')
  @RequirePermissions('reports:read')
  getCustomers(
    @CurrentUser('organizationId') orgId: string,
    @Query('search') search?: string,
  ) {
    return this.crm.getCustomers(orgId, search);
  }

  // Быстрый поиск клиента по телефону/карте для кассы (доступен кассиру).
  @Get('customers/lookup')
  @RequirePermissions('pos:use')
  lookup(@CurrentUser('organizationId') orgId: string, @Query('q') q: string) {
    return this.crm.findByLookup(orgId, q);
  }

  @Get('customers/:id')
  @RequirePermissions('reports:read')
  getCustomer(@CurrentUser('organizationId') orgId: string, @Param('id') id: string) {
    return this.crm.getCustomer(orgId, id);
  }

  @Post('customers')
  @RequirePermissions('pos:use')
  createCustomer(@CurrentUser('organizationId') orgId: string, @Body() body: unknown) {
    return this.crm.createCustomer(orgId, upsertCustomerSchema.parse(body));
  }

  @Patch('customers/:id')
  @RequirePermissions('org:write')
  updateCustomer(
    @CurrentUser('organizationId') orgId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.crm.updateCustomer(orgId, id, upsertCustomerSchema.parse(body));
  }

  @Post('customers/:id/bonus')
  @RequirePermissions('org:write')
  adjustBonus(
    @CurrentUser('organizationId') orgId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const dto = adjustBonusSchema.parse(body);
    return this.crm.adjustBonus(orgId, id, dto.amount);
  }
}
