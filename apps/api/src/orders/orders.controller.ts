import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { OrdersService } from './orders.service';
import { CurrentUser, JwtPayload } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import { AuditAction } from '../common/interceptors/audit-log.interceptor';
import {
  createOrderSchema,
  payOrderSchema,
  syncOrderSchema,
  addOrderItemsSchema,
  transferTableSchema,
} from '@cade/shared';

@ApiTags('orders')
@ApiBearerAuth()
@Controller('orders')
export class OrdersController {
  constructor(private orders: OrdersService) {}

  @Get()
  @RequirePermissions('orders:read')
  findAll(
    @CurrentUser('organizationId') orgId: string,
    @Query('outletId') outletId?: string,
    @Query('status') status?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.orders.findAll(
      orgId,
      outletId,
      status,
      page ? parseInt(page, 10) : 1,
      limit ? parseInt(limit, 10) : 20,
    );
  }

  @Get(':id/receipt')
  @RequirePermissions('orders:read', 'pos:use')
  getReceipt(@CurrentUser('organizationId') orgId: string, @Param('id') id: string) {
    return this.orders.getReceipt(orgId, id);
  }

  @Get(':id')
  @RequirePermissions('orders:read')
  findOne(@CurrentUser('organizationId') orgId: string, @Param('id') id: string) {
    return this.orders.findOne(orgId, id);
  }

  @Post()
  @RequirePermissions('orders:write', 'pos:use')
  create(@CurrentUser() user: JwtPayload, @Body() body: unknown) {
    return this.orders.create(user.organizationId, user.sub, createOrderSchema.parse(body));
  }

  @Post('sync')
  @RequirePermissions('orders:write', 'pos:use')
  sync(@CurrentUser() user: JwtPayload, @Body() body: unknown) {
    return this.orders.sync(user.organizationId, user.sub, syncOrderSchema.parse(body));
  }

  @Post(':id/items')
  @RequirePermissions('orders:write', 'pos:use')
  addItems(
    @CurrentUser('organizationId') orgId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.orders.addItems(orgId, id, addOrderItemsSchema.parse(body));
  }

  @Post(':id/transfer-table')
  @RequirePermissions('orders:write', 'pos:use')
  transferTable(
    @CurrentUser('organizationId') orgId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.orders.transferTable(orgId, id, transferTableSchema.parse(body));
  }

  @Post(':id/pay')
  @RequirePermissions('orders:write', 'pos:use')
  @AuditAction('order.pay', 'Order')
  pay(
    @CurrentUser('organizationId') orgId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.orders.pay(orgId, id, payOrderSchema.parse(body));
  }

  @Post(':id/cancel')
  @RequirePermissions('orders:write')
  cancel(@CurrentUser('organizationId') orgId: string, @Param('id') id: string) {
    return this.orders.cancel(orgId, id);
  }

  @Post(':id/send-kitchen')
  @RequirePermissions('orders:write', 'pos:use')
  sendToKitchen(@CurrentUser('organizationId') orgId: string, @Param('id') id: string) {
    return this.orders.sendToKitchen(orgId, id);
  }
}
