import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { MarketingService } from './marketing.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { createDiscountSchema, updateDiscountSchema, createLoyaltySchema, updateLoyaltySchema } from '@cade/shared';

@ApiTags('marketing')
@ApiBearerAuth()
@Controller('marketing')
export class MarketingController {
  constructor(private marketing: MarketingService) {}

  @Get('discounts')
  @RequirePermissions('orders:read')
  getDiscounts(@CurrentUser('organizationId') orgId: string) {
    return this.marketing.getDiscounts(orgId);
  }

  @Post('discounts')
  @RequirePermissions('org:write')
  createDiscount(@CurrentUser('organizationId') orgId: string, @Body() body: unknown) {
    const dto = createDiscountSchema.parse(body);
    return this.marketing.createDiscount(orgId, {
      ...dto,
      startAt: dto.startAt ? new Date(dto.startAt) : undefined,
      endAt: dto.endAt ? new Date(dto.endAt) : undefined,
    });
  }

  @Patch('discounts/:id')
  @RequirePermissions('org:write')
  updateDiscount(
    @CurrentUser('organizationId') orgId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const dto = updateDiscountSchema.parse(body);
    return this.marketing.updateDiscount(orgId, id, {
      ...dto,
      startAt: dto.startAt ? new Date(dto.startAt) : undefined,
      endAt: dto.endAt ? new Date(dto.endAt) : undefined,
    } as never);
  }

  @Delete('discounts/:id')
  @RequirePermissions('org:write')
  deleteDiscount(@CurrentUser('organizationId') orgId: string, @Param('id') id: string) {
    return this.marketing.deleteDiscount(orgId, id);
  }

  @Get('loyalty')
  @RequirePermissions('reports:read')
  getLoyalty(@CurrentUser('organizationId') orgId: string) {
    return this.marketing.getLoyaltyPrograms(orgId);
  }

  @Post('loyalty')
  @RequirePermissions('org:write')
  createLoyalty(@CurrentUser('organizationId') orgId: string, @Body() body: unknown) {
    return this.marketing.createLoyaltyProgram(orgId, createLoyaltySchema.parse(body));
  }

  @Patch('loyalty/:id')
  @RequirePermissions('org:write')
  updateLoyalty(
    @CurrentUser('organizationId') orgId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.marketing.updateLoyaltyProgram(orgId, id, updateLoyaltySchema.parse(body));
  }

  @Get('loyalty/:id/members')
  @RequirePermissions('reports:read')
  getMembers(@CurrentUser('organizationId') orgId: string, @Param('id') id: string) {
    return this.marketing.getMembers(id, orgId);
  }

  @Post('loyalty/:id/members')
  @RequirePermissions('org:write')
  addMember(
    @CurrentUser('organizationId') orgId: string,
    @Param('id') id: string,
    @Body() body: { phone: string; name?: string },
  ) {
    return this.marketing.addMember(id, orgId, body.phone, body.name);
  }
}
