import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { WarehouseService } from './warehouse.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { AuditAction } from '../common/interceptors/audit-log.interceptor';
import { createStockDocumentSchema } from '@cade/shared';
@ApiTags('warehouse')
@ApiBearerAuth()
@Controller('warehouse')
export class WarehouseController {
  constructor(private warehouse: WarehouseService) {}

  @Get()
  @RequirePermissions('warehouse:read')
  getWarehouses(@CurrentUser('organizationId') orgId: string) {
    return this.warehouse.getWarehouses(orgId);
  }

  @Get('balances')
  @RequirePermissions('warehouse:read')
  getBalances(
    @CurrentUser('organizationId') orgId: string,
    @Query('warehouseId') warehouseId?: string,
  ) {
    return this.warehouse.getBalances(orgId, warehouseId);
  }

  @Get('movement')
  @RequirePermissions('warehouse:read')
  stockMovement(
    @CurrentUser('organizationId') orgId: string,
    @Query('warehouseId') warehouseId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.warehouse.stockMovement(orgId, { warehouseId, from, to });
  }

  @Get('documents')
  @RequirePermissions('warehouse:read')
  getDocuments(
    @CurrentUser('organizationId') orgId: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.warehouse.getDocuments(
      orgId,
      page ? parseInt(page, 10) : 1,
      limit ? parseInt(limit, 10) : 20,
    );
  }

  @Post('documents')
  @RequirePermissions('warehouse:write')
  createDocument(@CurrentUser('organizationId') orgId: string, @Body() body: unknown) {
    return this.warehouse.createDocument(orgId, createStockDocumentSchema.parse(body));
  }

  @Post('documents/:id/post')
  @RequirePermissions('warehouse:write')
  @AuditAction('stock.post', 'StockDocument')
  postDocument(@CurrentUser('organizationId') orgId: string, @Param('id') id: string) {    return this.warehouse.postDocument(orgId, id);
  }
}
