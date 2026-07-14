import { Body, Controller, Get, Param, Patch, Query } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { KitchenService } from './kitchen.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { updateKitchenItemSchema } from '@cade/shared';

@ApiTags('kitchen')
@ApiBearerAuth()
@Controller('kitchen')
export class KitchenController {
  constructor(private kitchen: KitchenService) {}

  @Get('tickets')
  @RequirePermissions('orders:read')
  getTickets(
    @CurrentUser('organizationId') orgId: string,
    @Query('outletId') outletId: string,
  ) {
    return this.kitchen.getTickets(orgId, outletId);
  }

  @Patch('items/:id/status')
  @RequirePermissions('orders:write')
  updateStatus(
    @CurrentUser('organizationId') orgId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.kitchen.updateItemStatus(orgId, id, updateKitchenItemSchema.parse(body));
  }
}
