import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { FinanceService } from './finance.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import {
  createFinanceTransactionSchema,
  upsertFinanceAccountSchema,
  upsertFinanceCategorySchema,
} from '@cade/shared';

@ApiTags('finance')
@ApiBearerAuth()
@Controller('finance')
export class FinanceController {
  constructor(private finance: FinanceService) {}

  @Get('accounts')
  @RequirePermissions('reports:read')
  getAccounts(@CurrentUser('organizationId') orgId: string) {
    return this.finance.getAccounts(orgId);
  }

  @Post('accounts')
  @RequirePermissions('org:write')
  createAccount(@CurrentUser('organizationId') orgId: string, @Body() body: unknown) {
    return this.finance.createAccount(orgId, upsertFinanceAccountSchema.parse(body));
  }

  @Patch('accounts/:id')
  @RequirePermissions('org:write')
  updateAccount(
    @CurrentUser('organizationId') orgId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.finance.updateAccount(orgId, id, upsertFinanceAccountSchema.parse(body));
  }

  @Get('categories')
  @RequirePermissions('reports:read')
  getCategories(@CurrentUser('organizationId') orgId: string) {
    return this.finance.getCategories(orgId);
  }

  @Post('categories')
  @RequirePermissions('org:write')
  createCategory(@CurrentUser('organizationId') orgId: string, @Body() body: unknown) {
    return this.finance.createCategory(orgId, upsertFinanceCategorySchema.parse(body));
  }

  @Get('transactions')
  @RequirePermissions('reports:read')
  getTransactions(
    @CurrentUser('organizationId') orgId: string,
    @Query('accountId') accountId?: string,
    @Query('kind') kind?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
  ) {
    return this.finance.getTransactions(
      orgId,
      { accountId, kind, from, to },
      page ? parseInt(page, 10) : 1,
      limit ? parseInt(limit, 10) : 50,
    );
  }

  @Post('transactions')
  @RequirePermissions('org:write')
  createTransaction(@CurrentUser('organizationId') orgId: string, @Body() body: unknown) {
    return this.finance.createTransaction(orgId, createFinanceTransactionSchema.parse(body));
  }

  @Get('report')
  @RequirePermissions('reports:read')
  report(
    @CurrentUser('organizationId') orgId: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
  ) {
    return this.finance.report(orgId, from, to);
  }
}
