import { Controller, Get, Header, Query, Res } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { Response } from 'express';
import { ReportsService } from './reports.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';

@ApiTags('reports')
@ApiBearerAuth()
@Controller('reports')
export class ReportsController {
  constructor(private reports: ReportsService) {}

  @Get('dashboard')
  @RequirePermissions('reports:read')
  dashboard(
    @CurrentUser('organizationId') orgId: string,
    @Query('outletId') outletId?: string,
  ) {
    return this.reports.dashboard(orgId, outletId);
  }

  @Get('sales-by-day')
  @RequirePermissions('reports:read')
  salesByDay(
    @CurrentUser('organizationId') orgId: string,
    @Query('days') days?: string,
    @Query('outletId') outletId?: string,
  ) {
    return this.reports.salesByDay(orgId, days ? parseInt(days, 10) : 30, outletId);
  }

  @Get('top-products')
  @RequirePermissions('reports:read')
  topProducts(@CurrentUser('organizationId') orgId: string) {
    return this.reports.topProducts(orgId);
  }

  @Get('sales-by-outlet')
  @RequirePermissions('reports:read')
  salesByOutlet(@CurrentUser('organizationId') orgId: string) {
    return this.reports.salesByOutlet(orgId);
  }

  @Get('realization')
  @RequirePermissions('reports:read')
  realization(
    @CurrentUser('organizationId') orgId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('outletId') outletId?: string,
  ) {
    return this.reports.realization(orgId, from, to, outletId);
  }

  @Get('abc')
  @RequirePermissions('reports:read')
  abc(
    @CurrentUser('organizationId') orgId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('outletId') outletId?: string,
  ) {
    return this.reports.abcAnalysis(orgId, from, to, outletId);
  }

  @Get('totals')
  @RequirePermissions('reports:read')
  totals(
    @CurrentUser('organizationId') orgId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('outletId') outletId?: string,
  ) {
    return this.reports.salesTotals(orgId, from, to, outletId);
  }

  @Get('by-employees')
  @RequirePermissions('reports:read')
  byEmployees(
    @CurrentUser('organizationId') orgId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('outletId') outletId?: string,
  ) {
    return this.reports.byEmployees(orgId, from, to, outletId);
  }

  @Get('by-customers')
  @RequirePermissions('reports:read')
  byCustomers(
    @CurrentUser('organizationId') orgId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.reports.byCustomers(orgId, from, to);
  }

  @Get('by-categories')
  @RequirePermissions('reports:read')
  byCategories(
    @CurrentUser('organizationId') orgId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('outletId') outletId?: string,
  ) {
    return this.reports.byCategories(orgId, from, to, outletId);
  }

  @Get('export/realization')
  @RequirePermissions('reports:read')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  exportRealization(
    @CurrentUser('organizationId') orgId: string,
    @Res() res: Response,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('outletId') outletId?: string,
  ) {
    return this.reports.realization(orgId, from, to, outletId).then((rows) => {
      const csv = this.reports.toCsv(rows, ['name', 'quantity', 'revenue', 'cost', 'profit', 'margin']);
      res.setHeader('Content-Disposition', 'attachment; filename="realization.csv"');
      res.send(csv);
    });
  }

  @Get('export/abc')
  @RequirePermissions('reports:read')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  exportAbc(
    @CurrentUser('organizationId') orgId: string,
    @Res() res: Response,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('outletId') outletId?: string,
  ) {
    return this.reports.abcAnalysis(orgId, from, to, outletId).then((rows) => {
      const csv = this.reports.toCsv(rows, ['name', 'revenue', 'revenueShare', 'cumulativeShare', 'class']);
      res.setHeader('Content-Disposition', 'attachment; filename="abc.csv"');
      res.send(csv);
    });
  }
}
