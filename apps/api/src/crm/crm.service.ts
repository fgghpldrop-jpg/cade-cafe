import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@cade/db';
import type { Customer, DiscountGroup } from '@cade/db';
import { PrismaService } from '../prisma/prisma.service';
import type { UpsertCustomerDto, UpsertDiscountGroupDto } from '@cade/shared';

export interface CustomerBenefits {
  discountPercent: Prisma.Decimal;
  bonusPercent: Prisma.Decimal;
  allowBonusPayment: boolean;
}

@Injectable()
export class CrmService {
  constructor(private prisma: PrismaService) {}

  // ─── Discount groups ──────────────────────────────────────────

  getDiscountGroups(organizationId: string) {
    return this.prisma.discountGroup.findMany({
      where: { organizationId },
      orderBy: [{ sortOrder: 'asc' }, { minTotalSpent: 'asc' }],
      include: { _count: { select: { customers: true } } },
    });
  }

  createDiscountGroup(organizationId: string, dto: UpsertDiscountGroupDto) {
    return this.prisma.discountGroup.create({ data: { organizationId, ...dto } });
  }

  async updateDiscountGroup(organizationId: string, id: string, dto: UpsertDiscountGroupDto) {
    const group = await this.prisma.discountGroup.findFirst({ where: { id, organizationId } });
    if (!group) throw new NotFoundException('Discount group not found');
    return this.prisma.discountGroup.update({ where: { id }, data: dto });
  }

  // ─── Customers ────────────────────────────────────────────────

  getCustomers(organizationId: string, search?: string) {
    return this.prisma.customer.findMany({
      where: {
        organizationId,
        ...(search
          ? {
              OR: [
                { name: { contains: search, mode: 'insensitive' } },
                { phone: { contains: search } },
                { cardNumber: { contains: search } },
              ],
            }
          : {}),
      },
      orderBy: { totalSpent: 'desc' },
      include: { discountGroup: true },
      take: 200,
    });
  }

  async getCustomer(organizationId: string, id: string) {
    const customer = await this.prisma.customer.findFirst({
      where: { id, organizationId },
      include: {
        discountGroup: true,
        orders: {
          where: { status: 'PAID' },
          orderBy: { paidAt: 'desc' },
          take: 20,
          select: {
            id: true,
            total: true,
            bonusEarned: true,
            bonusSpent: true,
            paidAt: true,
            outlet: { select: { name: true } },
          },
        },
      },
    });
    if (!customer) throw new NotFoundException('Customer not found');

    const paidOrders = customer.orders.length;
    const avgCheck = paidOrders
      ? Number(customer.totalSpent) / Math.max(customer.visitCount, 1)
      : 0;

    return { ...customer, averageCheck: Number(avgCheck.toFixed(2)) };
  }

  // Поиск клиента по телефону/карте — используется на кассе.
  findByLookup(organizationId: string, query: string) {
    return this.prisma.customer.findFirst({
      where: {
        organizationId,
        isActive: true,
        OR: [{ phone: query }, { cardNumber: query }],
      },
      include: { discountGroup: true },
    });
  }

  createCustomer(organizationId: string, dto: UpsertCustomerDto) {
    return this.prisma.customer.create({
      data: {
        organizationId,
        name: dto.name,
        phone: dto.phone,
        email: dto.email || null,
        cardNumber: dto.cardNumber,
        birthday: dto.birthday,
        discountGroupId: dto.discountGroupId || null,
        discountPercent: dto.discountPercent ?? null,
        note: dto.note,
      },
    });
  }

  async updateCustomer(organizationId: string, id: string, dto: UpsertCustomerDto) {
    const customer = await this.prisma.customer.findFirst({ where: { id, organizationId } });
    if (!customer) throw new NotFoundException('Customer not found');
    return this.prisma.customer.update({
      where: { id },
      data: {
        name: dto.name,
        phone: dto.phone,
        email: dto.email || null,
        cardNumber: dto.cardNumber,
        birthday: dto.birthday,
        discountGroupId: dto.discountGroupId ?? null,
        discountPercent: dto.discountPercent ?? null,
        note: dto.note,
        isActive: dto.isActive ?? customer.isActive,
      },
    });
  }

  async adjustBonus(organizationId: string, id: string, amount: number) {
    const customer = await this.prisma.customer.findFirst({ where: { id, organizationId } });
    if (!customer) throw new NotFoundException('Customer not found');
    const next = Math.max(0, customer.bonusBalance + amount);
    return this.prisma.customer.update({ where: { id }, data: { bonusBalance: next } });
  }

  // ─── Loyalty math (used inside the order payment transaction) ──

  benefitsFor(customer: Customer & { discountGroup?: DiscountGroup | null }): CustomerBenefits {
    const group = customer.discountGroup;
    const discountPercent =
      customer.discountPercent ?? group?.discountPercent ?? new Prisma.Decimal(0);
    const bonusPercent = group?.bonusPercent ?? new Prisma.Decimal(0);
    const allowBonusPayment = group?.allowBonusPayment ?? true;
    return {
      discountPercent: new Prisma.Decimal(discountPercent),
      bonusPercent: new Prisma.Decimal(bonusPercent),
      allowBonusPayment,
    };
  }

  // Начисляет/списывает бонусы, обновляет статистику клиента и переводит его между
  // скидочными группами при достижении порога суммы покупок. Вызывается в транзакции оплаты.
  async settleOrderLoyalty(
    tx: Prisma.TransactionClient,
    params: {
      customerId: string;
      saleTotal: Prisma.Decimal;
      bonusToRedeem: number;
    },
  ): Promise<{ bonusSpent: number; bonusEarned: number }> {
    const customer = await tx.customer.findUnique({
      where: { id: params.customerId },
      include: { discountGroup: true },
    });
    if (!customer) return { bonusSpent: 0, bonusEarned: 0 };

    const benefits = this.benefitsFor(customer);
    const maxRedeemByTotal = Math.floor(Number(params.saleTotal));
    const bonusSpent = benefits.allowBonusPayment
      ? Math.max(0, Math.min(params.bonusToRedeem, customer.bonusBalance, maxRedeemByTotal))
      : 0;

    const paidValue = params.saleTotal.sub(bonusSpent);
    const bonusEarned = Math.round(Number(paidValue.mul(benefits.bonusPercent).div(100)));

    const newBalance = customer.bonusBalance - bonusSpent + bonusEarned;
    const newTotalSpent = customer.totalSpent.add(params.saleTotal);

    // Автопереход в наиболее выгодную группу, порог которой уже достигнут.
    const groups = await tx.discountGroup.findMany({
      where: { organizationId: customer.organizationId, isActive: true },
      orderBy: { minTotalSpent: 'desc' },
    });
    const targetGroup = groups.find((g) => newTotalSpent.gte(g.minTotalSpent));

    await tx.customer.update({
      where: { id: customer.id },
      data: {
        bonusBalance: newBalance,
        totalSpent: newTotalSpent,
        visitCount: { increment: 1 },
        ...(targetGroup && targetGroup.id !== customer.discountGroupId
          ? { discountGroupId: targetGroup.id }
          : {}),
      },
    });

    return { bonusSpent, bonusEarned };
  }
}
