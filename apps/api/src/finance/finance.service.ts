import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { Prisma } from '@cade/db';
import { PrismaService } from '../prisma/prisma.service';
import type {
  CreateFinanceTransactionDto,
  UpsertFinanceAccountDto,
  UpsertFinanceCategoryDto,
} from '@cade/shared';
import { paginate, paginationArgs } from '../common/dto/pagination.dto';

@Injectable()
export class FinanceService {
  constructor(private prisma: PrismaService) {}

  // ─── Accounts ─────────────────────────────────────────────────

  getAccounts(organizationId: string) {
    return this.prisma.financeAccount.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'asc' },
    });
  }

  async createAccount(organizationId: string, dto: UpsertFinanceAccountDto) {
    if (dto.isDefault) {
      await this.prisma.financeAccount.updateMany({
        where: { organizationId },
        data: { isDefault: false },
      });
    }
    return this.prisma.financeAccount.create({ data: { organizationId, ...dto } });
  }

  async updateAccount(organizationId: string, id: string, dto: UpsertFinanceAccountDto) {
    const account = await this.prisma.financeAccount.findFirst({ where: { id, organizationId } });
    if (!account) throw new NotFoundException('Account not found');
    if (dto.isDefault) {
      await this.prisma.financeAccount.updateMany({
        where: { organizationId },
        data: { isDefault: false },
      });
    }
    return this.prisma.financeAccount.update({ where: { id }, data: dto });
  }

  // ─── Categories ───────────────────────────────────────────────

  getCategories(organizationId: string) {
    return this.prisma.financeCategory.findMany({
      where: { organizationId },
      orderBy: { name: 'asc' },
    });
  }

  createCategory(organizationId: string, dto: UpsertFinanceCategoryDto) {
    return this.prisma.financeCategory.create({ data: { organizationId, ...dto } });
  }

  // ─── Transactions ─────────────────────────────────────────────

  async getTransactions(
    organizationId: string,
    filters: { accountId?: string; kind?: string; from?: string; to?: string },
    page = 1,
    limit = 50,
  ) {
    const { skip, take, page: p, limit: l } = paginationArgs(page, limit);
    const where: Prisma.FinanceTransactionWhereInput = {
      organizationId,
      ...(filters.accountId ? { accountId: filters.accountId } : {}),
      ...(filters.kind ? { kind: filters.kind as never } : {}),
      ...(filters.from || filters.to
        ? {
            createdAt: {
              ...(filters.from ? { gte: new Date(filters.from) } : {}),
              ...(filters.to ? { lte: new Date(filters.to) } : {}),
            },
          }
        : {}),
    };

    const [data, total] = await Promise.all([
      this.prisma.financeTransaction.findMany({
        where,
        include: { account: true, category: true },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.financeTransaction.count({ where }),
    ]);

    return paginate(data, total, p, l);
  }

  async createTransaction(organizationId: string, dto: CreateFinanceTransactionDto) {
    const account = await this.prisma.financeAccount.findFirst({
      where: { id: dto.accountId, organizationId },
    });
    if (!account) throw new NotFoundException('Account not found');

    return this.prisma.$transaction(async (tx) => {
      const txn = await tx.financeTransaction.create({
        data: {
          organizationId,
          accountId: dto.accountId,
          categoryId: dto.categoryId || null,
          kind: dto.kind,
          amount: dto.amount,
          comment: dto.comment,
        },
      });
      const delta = dto.kind === 'INCOME' ? dto.amount : -dto.amount;
      await tx.financeAccount.update({
        where: { id: dto.accountId },
        data: { balance: { increment: delta } },
      });
      return txn;
    });
  }

  // Финансовый отчёт: доходы, расходы, чистая прибыль и разбивка по статьям.
  async report(organizationId: string, from?: string, to?: string) {
    const where: Prisma.FinanceTransactionWhereInput = {
      organizationId,
      ...(from || to
        ? {
            createdAt: {
              ...(from ? { gte: new Date(from) } : {}),
              ...(to ? { lte: new Date(to) } : {}),
            },
          }
        : {}),
    };

    const grouped = await this.prisma.financeTransaction.groupBy({
      by: ['kind', 'categoryId'],
      where,
      _sum: { amount: true },
    });

    const categories = await this.prisma.financeCategory.findMany({
      where: { organizationId },
      select: { id: true, name: true },
    });
    const catName = (id: string | null) =>
      id ? categories.find((c) => c.id === id)?.name ?? 'Без статьи' : 'Без статьи';

    let income = new Prisma.Decimal(0);
    let expense = new Prisma.Decimal(0);
    const byCategory: { category: string; kind: string; amount: number }[] = [];

    for (const g of grouped) {
      const amount = g._sum.amount ?? new Prisma.Decimal(0);
      if (g.kind === 'INCOME') income = income.add(amount);
      else expense = expense.add(amount);
      byCategory.push({ category: catName(g.categoryId), kind: g.kind, amount: Number(amount) });
    }

    return {
      income: Number(income),
      expense: Number(expense),
      netProfit: Number(income.sub(expense)),
      byCategory: byCategory.sort((a, b) => b.amount - a.amount),
    };
  }

  // Автоматическая проводка выручки при оплате заказа (вызывается в транзакции оплаты).
  async recordOrderIncome(
    tx: Prisma.TransactionClient,
    organizationId: string,
    amount: Prisma.Decimal,
    orderId: string,
  ) {
    if (amount.lte(0)) return;
    const account = await tx.financeAccount.findFirst({
      where: { organizationId, isActive: true },
      orderBy: { isDefault: 'desc' },
    });
    if (!account) return;

    let category = await tx.financeCategory.findFirst({
      where: { organizationId, kind: 'INCOME', name: 'Выручка' },
    });
    if (!category) {
      category = await tx.financeCategory.create({
        data: { organizationId, kind: 'INCOME', name: 'Выручка', isSystem: true },
      });
    }

    await tx.financeTransaction.create({
      data: {
        organizationId,
        accountId: account.id,
        categoryId: category.id,
        kind: 'INCOME',
        amount,
        comment: 'Оплата заказа',
        orderId,
      },
    });
    await tx.financeAccount.update({
      where: { id: account.id },
      data: { balance: { increment: amount } },
    });
  }
}
