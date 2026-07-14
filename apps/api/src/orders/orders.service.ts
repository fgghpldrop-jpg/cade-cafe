import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { Prisma, OrderStatus } from '@cade/db';
import { PrismaService } from '../prisma/prisma.service';
import { WarehouseService } from '../warehouse/warehouse.service';
import { CrmService } from '../crm/crm.service';
import { FinanceService } from '../finance/finance.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import {
  CreateOrderDto,
  PayOrderDto,
  SyncOrderDto,
  AddOrderItemsDto,
  TransferTableDto,
} from '@cade/shared';
import { paginate, paginationArgs } from '../common/dto/pagination.dto';

const PAYABLE_STATUSES: OrderStatus[] = ['DRAFT', 'PENDING', 'IN_PROGRESS', 'READY'];

type BuiltOrderItem = {
  productId: string;
  name: string;
  quantity: number;
  unitPrice: Prisma.Decimal;
  total: Prisma.Decimal;
  comment?: string;
  modifiers?: { create: { modifierId: string; name: string; price: Prisma.Decimal }[] };
};

@Injectable()
export class OrdersService {
  constructor(
    private prisma: PrismaService,
    private warehouse: WarehouseService,
    private crm: CrmService,
    private finance: FinanceService,
    private realtime: RealtimeGateway,
  ) {}

  async findAll(
    organizationId: string,
    outletId?: string,
    status?: string,
    page = 1,
    limit = 20,
  ) {
    const { skip, take, page: p, limit: l } = paginationArgs(page, limit);
    const where = {
      organizationId,
      ...(outletId ? { outletId } : {}),
      ...(status ? { status: status as OrderStatus } : {}),
    };

    const [data, total] = await Promise.all([
      this.prisma.order.findMany({
        where,
        include: {
          items: { include: { modifiers: true } },
          payments: { include: { paymentType: true } },
          outlet: true,
          cashier: { select: { id: true, firstName: true, lastName: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.order.count({ where }),
    ]);

    return paginate(data, total, p, l);
  }

  async findOne(organizationId: string, id: string) {
    const order = await this.prisma.order.findFirst({
      where: { id, organizationId },
      include: {
        items: { include: { modifiers: true, product: true } },
        payments: { include: { paymentType: true } },
        delivery: true,
        syncEvents: { orderBy: { createdAt: 'desc' }, take: 20 },
      },
    });
    if (!order) throw new NotFoundException('Order not found');
    return order;
  }

  async getReceipt(organizationId: string, orderId: string) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, organizationId, status: 'PAID' },
      include: {
        items: { include: { modifiers: true } },
        payments: { include: { paymentType: true } },
        outlet: { select: { id: true, name: true } },
        cashier: { select: { id: true, firstName: true, lastName: true } },
        table: { select: { id: true, name: true } },
      },
    });
    if (!order) throw new NotFoundException('Paid order not found');
    return order;
  }

  private async assertOutlet(organizationId: string, outletId: string) {
    const outlet = await this.prisma.outlet.findFirst({
      where: { id: outletId, organizationId },
      include: { warehouse: true },
    });
    if (!outlet) throw new NotFoundException('Outlet not found');
    return outlet;
  }

  private async assertOpenShift(organizationId: string, outletId: string, shiftId?: string) {
    if (shiftId) {
      const shift = await this.prisma.shift.findFirst({
        where: { id: shiftId, organizationId, outletId, status: 'OPEN' },
      });
      if (!shift) throw new BadRequestException('Shift is not open for this outlet');
      return shift;
    }
    const current = await this.prisma.shift.findFirst({
      where: { organizationId, outletId, status: 'OPEN' },
    });
    if (!current) throw new BadRequestException('Open a shift before creating or paying orders');
    return current;
  }

  private async assertTable(organizationId: string, outletId: string, tableId?: string) {
    if (!tableId) return;
    const table = await this.prisma.table.findFirst({
      where: { id: tableId, hall: { organizationId, outletId } },
    });
    if (!table) throw new BadRequestException('Table not found for this outlet');
  }

  async create(organizationId: string, cashierId: string, dto: CreateOrderDto) {
    if (dto.clientOrderId) {
      const existing = await this.prisma.order.findUnique({
        where: {
          organizationId_clientOrderId: {
            organizationId,
            clientOrderId: dto.clientOrderId,
          },
        },
      });
      if (existing) return existing;
    }

    const outlet = await this.assertOutlet(organizationId, dto.outletId);
    const shift = await this.assertOpenShift(organizationId, dto.outletId, dto.shiftId);
    await this.assertTable(organizationId, dto.outletId, dto.tableId);

    const orderItems = await this.buildOrderItems(organizationId, dto.items, dto.outletId);
    const subtotal = orderItems.reduce((sum, item) => sum.add(item.total), new Prisma.Decimal(0));

    const order = await this.prisma.order.create({
      data: {
        organizationId,
        outletId: outlet.id,
        shiftId: shift.id,
        cashierId,
        tableId: dto.tableId,
        customerId: dto.customerId,
        clientOrderId: dto.clientOrderId,
        version: dto.version ?? 1,
        type: dto.type ?? 'DINE_IN',
        status: 'DRAFT',
        subtotal,
        total: subtotal,
        comment: dto.comment,
        items: { create: orderItems },
      },
      include: { items: { include: { modifiers: true } } },
    });

    this.realtime.emitOrderUpdate(dto.outletId, order);
    return order;
  }

  async addItems(organizationId: string, orderId: string, dto: AddOrderItemsDto) {
    const order = await this.findOne(organizationId, orderId);
    if (!PAYABLE_STATUSES.includes(order.status)) {
      throw new BadRequestException('Cannot add items to this order');
    }

    const orderItems = await this.buildOrderItems(organizationId, dto.items, order.outletId);
    const added = orderItems.reduce((sum, item) => sum.add(item.total), new Prisma.Decimal(0));
    const subtotal = order.subtotal.add(added);

    const updated = await this.prisma.order.update({
      where: { id: orderId },
      data: {
        subtotal,
        total: subtotal.sub(order.discountAmount),
        version: { increment: 1 },
        items: { create: orderItems },
        status: order.status === 'DRAFT' ? 'DRAFT' : order.status,
      },
      include: { items: { include: { modifiers: true } } },
    });

    this.realtime.emitOrderUpdate(order.outletId, updated);
    return updated;
  }

  async transferTable(organizationId: string, orderId: string, dto: TransferTableDto) {
    const order = await this.findOne(organizationId, orderId);
    if (!PAYABLE_STATUSES.includes(order.status)) {
      throw new BadRequestException('Cannot transfer a closed order');
    }
    await this.assertTable(organizationId, order.outletId, dto.tableId);

    const updated = await this.prisma.order.update({
      where: { id: orderId },
      data: { tableId: dto.tableId, version: { increment: 1 } },
      include: { items: { include: { modifiers: true } }, table: true },
    });

    this.realtime.emitOrderUpdate(order.outletId, updated);
    return updated;
  }

  async sync(organizationId: string, cashierId: string, dto: SyncOrderDto) {
    const existing = await this.prisma.order.findUnique({
      where: {
        organizationId_clientOrderId: {
          organizationId,
          clientOrderId: dto.clientOrderId,
        },
      },
    });

    if (existing) {
      if (existing.version >= dto.version) {
        return { order: existing, conflict: false };
      }
      if (existing.status === 'PAID') {
        throw new ConflictException('Cannot update paid order');
      }
    }

    const order = existing
      ? await this.updateDraft(organizationId, existing.id, dto)
      : await this.create(organizationId, cashierId, {
          ...dto.order,
          clientOrderId: dto.clientOrderId,
          version: dto.version,
        });

    await this.prisma.syncEvent.create({
      data: {
        orderId: order.id,
        deviceId: dto.deviceId,
        eventType: 'SYNC',
        payload: dto as unknown as Prisma.InputJsonValue,
        version: dto.version,
      },
    });

    return { order, conflict: false };
  }

  private async updateDraft(organizationId: string, orderId: string, dto: SyncOrderDto) {
    await this.prisma.orderItem.deleteMany({ where: { orderId } });
    const orderItems = await this.buildOrderItems(
      organizationId,
      dto.order.items,
      dto.order.outletId,
    );
    const subtotal = orderItems.reduce((sum, item) => sum.add(item.total), new Prisma.Decimal(0));

    return this.prisma.order.update({
      where: { id: orderId },
      data: {
        version: dto.version,
        subtotal,
        total: subtotal,
        comment: dto.order.comment,
        items: { create: orderItems },
      },
      include: { items: true },
    });
  }

  private async buildOrderItems(
    organizationId: string,
    items: CreateOrderDto['items'],
    outletId: string,
  ): Promise<BuiltOrderItem[]> {
    const result: BuiltOrderItem[] = [];

    for (const item of items) {
      const product = await this.prisma.product.findFirst({
        where: { id: item.productId, organizationId, isActive: true },
        include: {
          prices: { where: { OR: [{ outletId }, { outletId: null }] } },
          modifierLinks: { include: { group: { include: { modifiers: true } } } },
        },
      });
      if (!product) throw new NotFoundException(`Product ${item.productId} not found`);

      const price =
        product.prices.find((p) => p.outletId === outletId)?.price ??
        product.prices.find((p) => !p.outletId)?.price;

      if (!price || price.lte(0)) {
        throw new BadRequestException(`Product ${product.name} has no price for this outlet`);
      }

      let modifierTotal = new Prisma.Decimal(0);
      const modifiers: { modifierId: string; name: string; price: Prisma.Decimal }[] = [];

      for (const link of product.modifierLinks) {
        const group = link.group;
        const selected = (item.modifierIds ?? []).filter((id) =>
          group.modifiers.some((m) => m.id === id),
        );
        if (group.isRequired && selected.length < group.minSelect) {
          throw new BadRequestException(`Modifier group "${group.name}" requires a selection`);
        }
        if (selected.length > group.maxSelect) {
          throw new BadRequestException(`Too many modifiers for "${group.name}"`);
        }
      }

      if (item.modifierIds?.length) {
        const allModifiers = product.modifierLinks.flatMap((l) => l.group.modifiers);
        for (const modId of item.modifierIds) {
          const mod = allModifiers.find((m) => m.id === modId);
          if (!mod) {
            throw new BadRequestException(`Invalid modifier ${modId}`);
          }
          modifierTotal = modifierTotal.add(mod.price);
          modifiers.push({
            modifierId: mod.id,
            name: mod.name,
            price: mod.price,
          });
        }
      }

      const unitPrice = price.add(modifierTotal);
      const total = unitPrice.mul(item.quantity);

      result.push({
        productId: product.id,
        name: product.name,
        quantity: item.quantity,
        unitPrice,
        total,
        comment: item.comment,
        modifiers: modifiers.length ? { create: modifiers } : undefined,
      });
    }

    return result;
  }

  private async assertPaymentTypes(organizationId: string, paymentTypeIds: string[]) {
    const unique = [...new Set(paymentTypeIds)];
    const types = await this.prisma.paymentType.findMany({
      where: { organizationId, id: { in: unique }, isActive: true },
    });
    if (types.length !== unique.length) {
      throw new BadRequestException('Invalid or inactive payment type');
    }
  }

  async pay(organizationId: string, orderId: string, dto: PayOrderDto) {
    await this.assertPaymentTypes(
      organizationId,
      dto.payments.map((p) => p.paymentTypeId),
    );

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`
        SELECT id FROM "Order"
        WHERE id = ${orderId} AND "organizationId" = ${organizationId}
        FOR UPDATE
      `;

      const order = await tx.order.findFirst({
        where: { id: orderId, organizationId },
        include: {
          items: { include: { modifiers: true } },
          payments: true,
        },
      });
      if (!order) throw new NotFoundException('Order not found');
      if (order.status === 'PAID') throw new BadRequestException('Order already paid');
      if (!PAYABLE_STATUSES.includes(order.status)) {
        throw new BadRequestException(`Order status ${order.status} is not payable`);
      }
      if (!order.items.length) throw new BadRequestException('Order has no items');

      let shift = order.shiftId
        ? await tx.shift.findFirst({
            where: {
              id: order.shiftId,
              organizationId,
              outletId: order.outletId,
              status: 'OPEN',
            },
          })
        : null;
      if (!shift) {
        shift = await tx.shift.findFirst({
          where: { organizationId, outletId: order.outletId, status: 'OPEN' },
        });
      }
      if (!shift) {
        throw new BadRequestException('Open a shift before paying orders');
      }

      const customerId = dto.customerId ?? order.customerId ?? undefined;

      let discountAmount = new Prisma.Decimal(0);
      if (dto.discountCode) {
        const discount = await tx.discount.findFirst({
          where: { organizationId, promoCode: dto.discountCode, isActive: true },
        });
        if (discount) {
          discountAmount =
            discount.type === 'PERCENT'
              ? order.subtotal.mul(discount.value).div(100)
              : new Prisma.Decimal(discount.value);
        }
      }

      let customer = null;
      if (customerId) {
        customer = await tx.customer.findFirst({
          where: { id: customerId, organizationId },
          include: { discountGroup: true },
        });
        if (customer) {
          const benefits = this.crm.benefitsFor(customer);
          if (benefits.discountPercent.gt(0)) {
            const base = order.subtotal.sub(discountAmount);
            discountAmount = discountAmount.add(base.mul(benefits.discountPercent).div(100));
          }
        }
      }

      let saleTotal = order.subtotal.sub(discountAmount);
      if (saleTotal.lt(0)) saleTotal = new Prisma.Decimal(0);

      const outlet = await tx.outlet.findFirst({
        where: { id: order.outletId, organizationId },
        include: { warehouse: true },
      });

      let bonusSpent = 0;
      let bonusEarned = 0;
      if (customer) {
        const result = await this.crm.settleOrderLoyalty(tx, {
          customerId: customer.id,
          saleTotal,
          bonusToRedeem: dto.bonusToRedeem ?? 0,
        });
        bonusSpent = result.bonusSpent;
        bonusEarned = result.bonusEarned;
      }

      const amountDue = saleTotal.sub(bonusSpent);
      const paymentSum = dto.payments.reduce(
        (sum, p) => sum.add(p.amount),
        new Prisma.Decimal(0),
      );
      if (!paymentSum.equals(amountDue)) {
        throw new BadRequestException(
          `Payment sum ${paymentSum} does not match amount due ${amountDue}`,
        );
      }

      const claimed = await tx.order.updateMany({
        where: {
          id: orderId,
          organizationId,
          status: { in: PAYABLE_STATUSES },
        },
        data: {
          status: 'PAID',
          shiftId: shift.id,
          customerId: customer?.id,
          discountAmount,
          total: saleTotal,
          bonusSpent,
          bonusEarned,
          paidAt: new Date(),
        },
      });
      if (claimed.count !== 1) {
        throw new BadRequestException('Order already paid or not payable');
      }

      await tx.payment.createMany({
        data: dto.payments.map((p) => ({
          orderId,
          paymentTypeId: p.paymentTypeId,
          amount: p.amount,
          externalId: p.externalId,
        })),
      });

      const paid = await tx.order.findFirstOrThrow({
        where: { id: orderId },
        include: { items: true, payments: { include: { paymentType: true } } },
      });

      if (outlet?.warehouse) {
        for (const item of paid.items) {
          await this.warehouse.deductForOrder(
            tx,
            organizationId,
            outlet.warehouse.id,
            item.productId,
            item.quantity,
          );
        }
      }

      await tx.shift.update({
        where: { id: shift.id },
        data: { totalSales: { increment: saleTotal } },
      });

      await this.finance.recordOrderIncome(tx, organizationId, amountDue, orderId);

      return paid;
    });

    this.realtime.emitOrderUpdate(updated.outletId, updated);
    return updated;
  }

  async cancel(organizationId: string, orderId: string) {
    const order = await this.findOne(organizationId, orderId);
    if (order.status === 'PAID') throw new BadRequestException('Cannot cancel paid order');

    const updated = await this.prisma.order.update({
      where: { id: orderId },
      data: { status: 'CANCELLED' },
    });

    this.realtime.emitOrderUpdate(order.outletId, updated);
    return updated;
  }

  async sendToKitchen(organizationId: string, orderId: string) {
    const order = await this.findOne(organizationId, orderId);
    if (order.status === 'PAID' || order.status === 'CANCELLED') {
      throw new BadRequestException('Cannot send this order to kitchen');
    }

    await this.prisma.orderItem.updateMany({
      where: { orderId },
      data: { kitchenStatus: 'PENDING' },
    });

    const updated = await this.prisma.order.update({
      where: { id: orderId },
      data: { status: 'IN_PROGRESS' },
      include: {
        items: { include: { modifiers: true, product: true } },
        table: true,
      },
    });

    this.realtime.emitOrderUpdate(order.outletId, updated);
    this.realtime.emitKitchenUpdate(order.outletId, updated);
    return updated;
  }
}
