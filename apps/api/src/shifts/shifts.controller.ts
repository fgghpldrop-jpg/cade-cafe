import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { ShiftsService } from './shifts.service';
import { CurrentUser, JwtPayload } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { AuditAction } from '../common/interceptors/audit-log.interceptor';
import { openShiftSchema, closeShiftSchema } from '@cade/shared';

@ApiTags('shifts')
@ApiBearerAuth()
@Controller('shifts')
export class ShiftsController {
  constructor(private shifts: ShiftsService) {}

  @Get('current')
  @RequirePermissions('orders:read', 'pos:use')
  getCurrent(
    @CurrentUser('organizationId') orgId: string,
    @Query('outletId') outletId: string,
  ) {
    return this.shifts.getCurrent(orgId, outletId);
  }

  @Get()
  @RequirePermissions('orders:read')
  history(
    @CurrentUser('organizationId') orgId: string,
    @Query('outletId') outletId?: string,
  ) {
    return this.shifts.history(orgId, outletId);
  }

  @Get(':id/report')
  @RequirePermissions('orders:read', 'pos:use')
  getReport(@CurrentUser('organizationId') orgId: string, @Param('id') id: string) {
    return this.shifts.getReport(orgId, id);
  }

  @Post('open')
  @RequirePermissions('pos:use')
  open(@CurrentUser() user: JwtPayload, @Body() body: unknown) {
    const dto = openShiftSchema.parse(body);
    return this.shifts.open(user.organizationId, user.sub, dto.outletId, dto.openingCash);
  }

  @Post(':id/close')
  @RequirePermissions('pos:use')
  @AuditAction('shift.close', 'Shift')
  close(
    @CurrentUser('organizationId') orgId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    const dto = closeShiftSchema.parse(body);
    return this.shifts.close(orgId, id, dto.closingCash);
  }
}
