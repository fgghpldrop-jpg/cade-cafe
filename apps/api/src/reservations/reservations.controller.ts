import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { ReservationsService } from './reservations.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { createReservationSchema, updateReservationStatusSchema } from '@cade/shared';

@ApiTags('reservations')
@ApiBearerAuth()
@Controller('reservations')
export class ReservationsController {
  constructor(private reservations: ReservationsService) {}

  @Get()
  @RequirePermissions('orders:read')
  findAll(
    @CurrentUser('organizationId') orgId: string,
    @Query('outletId') outletId?: string,
    @Query('status') status?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.reservations.findAll(orgId, { outletId, status, from, to });
  }

  @Post()
  @RequirePermissions('orders:write')
  create(@CurrentUser('organizationId') orgId: string, @Body() body: unknown) {
    return this.reservations.create(orgId, createReservationSchema.parse(body));
  }

  @Patch(':id/status')
  @RequirePermissions('orders:write')
  updateStatus(
    @CurrentUser('organizationId') orgId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const dto = updateReservationStatusSchema.parse(body);
    return this.reservations.updateStatus(orgId, id, dto.status);
  }
}
