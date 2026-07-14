import { Injectable } from '@nestjs/common';
import { Prisma } from '@cade/db';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class ReportsService {
  constructor(private prisma: PrismaService) {}

  async dashboard(organizationId: string, outletId?: string) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const where: Prisma.OrderWhereInput = {
      organizationId,
      status: 'PAID',
      paidAt: { gte: today },
      ...(outletId ? { outletId } : {}),
    };

    const [todayOrders, todayRevenue, totalProducts, lowStock] = await Promise.all([
      this.prisma.order.count({ where }),
      this.prisma.order.aggregate({ where, _sum: { total: true } }),
      this.prisma.product.count({ where: { organizationId, isActive: true } }),
      this.prisma.stockBalance.count({
        where: {
          quantity: { lte: 5 },
          warehouse: { organizationId },
        },
      }),
    ]);

    return {
      todayOrders,
      todayRevenue: todayRevenue._sum.total ?? 0,
      totalProducts,
      lowStockCount: lowStock,
    };
  }

  async salesByDay(organizationId: string, days = 30, outletId?: string) {
    const since = new Date();
    since.setDate(since.getDate() - days);

    const orders = await this.prisma.order.findMany({
      where: {
        organizationId,
        status: 'PAID',
        paidAt: { gte: since },
        ...(outletId ? { outletId } : {}),
      },
      select: { paidAt: true, total: true },
    });

    const byDay: Record<string, { revenue: number; count: number }> = {};

    for (const order of orders) {
      if (!order.paidAt) continue;
      const day = order.paidAt.toISOString().slice(0, 10);
      if (!byDay[day]) byDay[day] = { revenue: 0, count: 0 };
      byDay[day].revenue += Number(order.total);
      byDay[day].count += 1;
    }

    return Object.entries(byDay)
      .map(([date, data]) => ({ date, ...data }))
      .sort((a, b) => a.date.localeCompare(b.date));
  }

  async topProducts(organizationId: string, limit = 10) {
    const items = await this.prisma.orderItem.groupBy({
      by: ['productId', 'name'],
      where: { order: { organizationId, status: 'PAID' } },
      _sum: { quantity: true, total: true },
      orderBy: { _sum: { total: 'desc' } },
      take: limit,
    });

    return items.map((i) => ({
      productId: i.productId,
      name: i.name,
      quantity: i._sum.quantity,
      revenue: i._sum.total,
    }));
  }

  async salesByOutlet(organizationId: string) {
    const result = await this.prisma.order.groupBy({
      by: ['outletId'],
      where: { organizationId, status: 'PAID' },
      _sum: { total: true },
      _count: true,
    });

    const outlets = await this.prisma.outlet.findMany({
      where: { organizationId },
      select: { id: true, name: true },
    });

    return result.map((r) => ({
      outlet: outlets.find((o) => o.id === r.outletId),
      revenue: r._sum.total,
      orders: r._count,
    }));
  }

  private paidOrderWhere(
    organizationId: string,
    from?: string,
    to?: string,
    outletId?: string,
  ): Prisma.OrderWhereInput {
    return {
      organizationId,
      status: 'PAID',
      ...(outletId ? { outletId } : {}),
      ...(from || to
        ? {
            paidAt: {
              ...(from ? { gte: new Date(from) } : {}),
              ...(to ? { lte: new Date(to) } : {}),
            },
          }
        : {}),
    };
  }

  // Отчёт «Реализация»: по каждому товару количество, выручка, себестоимость и прибыль.
  async realization(organizationId: string, from?: string, to?: string, outletId?: string) {
    const items = await this.prisma.orderItem.groupBy({
      by: ['productId', 'name'],
      where: { order: this.paidOrderWhere(organizationId, from, to, outletId) },
      _sum: { quantity: true, total: true },
      orderBy: { _sum: { total: 'desc' } },
    });

    const products = await this.prisma.product.findMany({
      where: { id: { in: items.map((i) => i.productId) } },
      select: { id: true, costPrice: true },
    });

    return items.map((i) => {
      const qty = Number(i._sum.quantity ?? 0);
      const revenue = Number(i._sum.total ?? 0);
      const costPrice = Number(products.find((p) => p.id === i.productId)?.costPrice ?? 0);
      const cost = Number((costPrice * qty).toFixed(2));
      const profit = Number((revenue - cost).toFixed(2));
      const margin = revenue ? Number(((profit / revenue) * 100).toFixed(1)) : 0;
      return { productId: i.productId, name: i.name, quantity: qty, revenue, cost, profit, margin };
    });
  }

  // ABC-анализ по вкладу в выручку: A ≤ 80%, B ≤ 95%, C — остальное.
  async abcAnalysis(organizationId: string, from?: string, to?: string, outletId?: string) {
    const rows = await this.realization(organizationId, from, to, outletId);
    const totalRevenue = rows.reduce((s, r) => s + r.revenue, 0);
    let cumulative = 0;
    return rows.map((r) => {
      cumulative += r.revenue;
      const cumulativeShare = totalRevenue ? (cumulative / totalRevenue) * 100 : 0;
      const cls = cumulativeShare <= 80 ? 'A' : cumulativeShare <= 95 ? 'B' : 'C';
      return {
        ...r,
        revenueShare: totalRevenue ? Number(((r.revenue / totalRevenue) * 100).toFixed(1)) : 0,
        cumulativeShare: Number(cumulativeShare.toFixed(1)),
        class: cls,
      };
    });
  }

  // Итоги продаж: выручка, прибыль, скидки, средний чек и разбивки по оплатам/категориям.
  async salesTotals(organizationId: string, from?: string, to?: string, outletId?: string) {
    const where = this.paidOrderWhere(organizationId, from, to, outletId);

    const [agg, count, paymentGroups, realization] = await Promise.all([
      this.prisma.order.aggregate({ where, _sum: { total: true, discountAmount: true } }),
      this.prisma.order.count({ where }),
      this.prisma.payment.groupBy({
        by: ['paymentTypeId'],
        where: { order: where },
        _sum: { amount: true },
      }),
      this.realization(organizationId, from, to, outletId),
    ]);

    const paymentTypes = await this.prisma.paymentType.findMany({
      where: { organizationId },
      select: { id: true, name: true },
    });

    const revenue = Number(agg._sum.total ?? 0);
    const profit = realization.reduce((s, r) => s + r.profit, 0);

    return {
      revenue,
      discounts: Number(agg._sum.discountAmount ?? 0),
      profit: Number(profit.toFixed(2)),
      orders: count,
      averageCheck: count ? Number((revenue / count).toFixed(2)) : 0,
      byPaymentType: paymentGroups.map((g) => ({
        paymentType: paymentTypes.find((p) => p.id === g.paymentTypeId)?.name ?? '—',
        amount: Number(g._sum.amount ?? 0),
      })),
    };
  }

  async byEmployees(organizationId: string, from?: string, to?: string, outletId?: string) {
    const orders = await this.prisma.order.groupBy({
      by: ['cashierId'],
      where: {
        ...this.paidOrderWhere(organizationId, from, to, outletId),
        cashierId: { not: null },
      },
      _sum: { total: true },
      _count: true,
    });

    const cashiers = await this.prisma.user.findMany({
      where: { id: { in: orders.map((o) => o.cashierId!).filter(Boolean) } },
      select: { id: true, firstName: true, lastName: true },
    });

    return orders.map((o) => ({
      cashier: cashiers.find((c) => c.id === o.cashierId),
      revenue: Number(o._sum.total ?? 0),
      orders: o._count,
    }));
  }

  async byCustomers(organizationId: string, from?: string, to?: string) {
    const orders = await this.prisma.order.groupBy({
      by: ['customerId'],
      where: {
        ...this.paidOrderWhere(organizationId, from, to),
        customerId: { not: null },
      },
      _sum: { total: true },
      _count: true,
    });

    const customers = await this.prisma.customer.findMany({
      where: { id: { in: orders.map((o) => o.customerId!).filter(Boolean) } },
      select: { id: true, name: true, phone: true, bonusBalance: true },
    });

    return orders
      .map((o) => ({
        customer: customers.find((c) => c.id === o.customerId),
        revenue: Number(o._sum.total ?? 0),
        orders: o._count,
      }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 50);
  }

  async byCategories(organizationId: string, from?: string, to?: string, outletId?: string) {
    const items = await this.prisma.orderItem.findMany({
      where: { order: this.paidOrderWhere(organizationId, from, to, outletId) },
      select: { total: true, product: { select: { categoryId: true, category: { select: { name: true } } } } },
    });

    const map = new Map<string, { name: string; revenue: number; count: number }>();
    for (const item of items) {
      const key = item.product.categoryId ?? 'none';
      const name = item.product.category?.name ?? 'Без категории';
      const row = map.get(key) ?? { name, revenue: 0, count: 0 };
      row.revenue += Number(item.total);
      row.count += 1;
      map.set(key, row);
    }
    return [...map.values()].sort((a, b) => b.revenue - a.revenue);
  }

  toCsv(rows: Record<string, unknown>[], columns: string[]): string {
    const header = columns.join(';');
    const lines = rows.map((row) =>
      columns.map((col) => {
        const val = row[col];
        if (val == null) return '';
        const str = String(val).replace(/"/g, '""');
        return str.includes(';') || str.includes('"') ? `"${str}"` : str;
      }).join(';'),
    );
    return '\uFEFF' + [header, ...lines].join('\n');
  }
}
