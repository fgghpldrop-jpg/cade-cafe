import { Body, Controller, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { OutletsService } from './outlets.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { createOutletSchema, updateOutletSchema } from '@cade/shared';

@ApiTags('outlets')
@ApiBearerAuth()
@Controller('outlets')
export class OutletsController {
  constructor(private outlets: OutletsService) {}

  @Get()
  @RequirePermissions('outlets:read')
  findAll(@CurrentUser('organizationId') orgId: string) {
    return this.outlets.findAll(orgId);
  }

  @Get(':id/floor')
  @RequirePermissions('pos:use')
  getFloor(@CurrentUser('organizationId') orgId: string, @Param('id') id: string) {
    return this.outlets.getFloor(orgId, id);
  }

  @Get(':id')
  @RequirePermissions('outlets:read')
  findOne(@CurrentUser('organizationId') orgId: string, @Param('id') id: string) {
    return this.outlets.findOne(orgId, id);
  }

  @Post()
  @RequirePermissions('outlets:write')
  create(@CurrentUser('organizationId') orgId: string, @Body() body: unknown) {
    return this.outlets.create(orgId, createOutletSchema.parse(body));
  }

  @Patch(':id')
  @RequirePermissions('outlets:write')
  update(
    @CurrentUser('organizationId') orgId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.outlets.update(orgId, id, updateOutletSchema.parse(body));
  }

  @Post('halls')
  @RequirePermissions('outlets:write')
  createHall(@CurrentUser('organizationId') orgId: string, @Body() body: unknown) {
    return this.outlets.createHall(orgId, body);
  }

  @Post('tables')
  @RequirePermissions('outlets:write')
  createTable(@CurrentUser('organizationId') orgId: string, @Body() body: unknown) {
    return this.outlets.createTable(orgId, body);
  }
}
