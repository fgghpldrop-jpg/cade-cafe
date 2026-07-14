import { Injectable, BadRequestException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@cade/db';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ShiftsService {
  constructor(private prisma: PrismaService) {}

  async getCurrent(organizationId: string, outletId: string) {
    const outlet = await this.prisma.outlet.findFirst({
      where: { id: outletId, organizationId },
    });
    if (!outlet) throw new NotFoundException('Outlet not found');

    return this.prisma.shift.findFirst({
      where: { organizationId, outletId, status: 'OPEN' },
      include: {
        cashier: { select: { id: true, firstName: true, lastName: true } },
        outlet: true,
      },
    });
  }

  async open(organizationId: string, cashierId: string, outletId: string, openingCash = 0) {
    const outlet = await this.prisma.outlet.findFirst({
      where: { id: outletId, organizationId },
    });
    if (!outlet) throw new NotFoundException('Outlet not found');

    const existing = await this.getCurrent(organizationId, outletId);
    if (existing) throw new BadRequestException('Shift already open');

    return this.prisma.shift.create({
      data: {
        organizationId,
        outletId,
        cashierId,
        openingCash,
        status: 'OPEN',
      },
      include: { outlet: true, cashier: true },
    });
  }

  async close(organizationId: string, shiftId: string, closingCash: number) {
    const shift = await this.prisma.shift.findFirst({
      where: { id: shiftId, organizationId, status: 'OPEN' },
    });
    if (!shift) throw new NotFoundException('Open shift not found');

    return this.prisma.shift.update({
      where: { id: shiftId },
      data: {
        status: 'CLOSED',
        closedAt: new Date(),
        closingCash,
      },
    });
  }

  async getReport(organizationId: string, shiftId: string) {
    const shift = await this.prisma.shift.findFirst({
      where: { id: shiftId, organizationId },
      include: {
        cashier: { select: { id: true, firstName: true, lastName: true } },
        outlet: { select: { id: true, name: true } },
      },
    });
    if (!shift) throw new NotFoundException('Shift not found');

    const orders = await this.prisma.order.findMany({
      where: { shiftId, organizationId, status: 'PAID' },
      include: {
        payments: { include: { paymentType: true } },
        items: true,
      },
    });

    const byPaymentType = new Map<
      string,
      { paymentTypeId: string; name: string; code: string; isCash: boolean; amount: Prisma.Decimal }
    >();

    let cashSales = new Prisma.Decimal(0);
    let itemCount = 0;
    let voidedCount = 0;

    for (const order of orders) {
      itemCount += order.items.length;
      for (const payment of order.payments) {
        const key = payment.paymentTypeId;
        const existing = byPaymentType.get(key);
        const amount = new Prisma.Decimal(payment.amount);
        if (existing) {
          existing.amount = existing.amount.add(amount);
        } else {
          byPaymentType.set(key, {
            paymentTypeId: payment.paymentTypeId,
            name: payment.paymentType.name,
            code: payment.paymentType.code,
            isCash: payment.paymentType.isCash,
            amount,
          });
        }
        if (payment.paymentType.isCash) {
          cashSales = cashSales.add(amount);
        }
      }
    }

    voidedCount = await this.prisma.order.count({
      where: { shiftId, organizationId, status: 'CANCELLED' },
    });

    const expectedCash = new Prisma.Decimal(shift.openingCash).add(cashSales);
    const closingCash = shift.closingCash ? new Prisma.Decimal(shift.closingCash) : null;
    const cashDifference = closingCash ? closingCash.sub(expectedCash) : null;

    return {
      shift,
      summary: {
        orderCount: orders.length,
        itemCount,
        voidedCount,
        totalSales: shift.totalSales,
        openingCash: shift.openingCash,
        cashSales,
        expectedCash,
        closingCash,
        cashDifference,
      },
      paymentsByType: [...byPaymentType.values()].map((row) => ({
        ...row,
        amount: row.amount,
      })),
      orders: orders.map((o) => ({
        id: o.id,
        total: o.total,
        paidAt: o.paidAt,
        payments: o.payments.map((p) => ({
          amount: p.amount,
          type: p.paymentType.code,
          fiscalReceipt: p.fiscalReceipt,
        })),
      })),
    };
  }

  async history(organizationId: string, outletId?: string) {
    return this.prisma.shift.findMany({
      where: { organizationId, ...(outletId ? { outletId } : {}) },
      include: {
        cashier: { select: { firstName: true, lastName: true } },
        outlet: { select: { name: true } },
      },
      orderBy: { openedAt: 'desc' },
      take: 50,
    });
  }
}
