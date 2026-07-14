import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { UpdateKitchenItemDto } from '@cade/shared';

@Injectable()
export class KitchenService {
  constructor(
    private prisma: PrismaService,
    private realtime: RealtimeGateway,
  ) {}

  async getTickets(organizationId: string, outletId: string) {
    const orders = await this.prisma.order.findMany({
      where: {
        organizationId,
        outletId,
        status: { in: ['PENDING', 'IN_PROGRESS', 'READY'] },
      },
      include: {
        items: {
          where: { kitchenStatus: { not: 'SERVED' } },
          include: { product: { select: { id: true, name: true } } },
        },
        table: true,
      },
      orderBy: { createdAt: 'asc' },
    });

    return orders.filter((o) => o.items.length > 0);
  }

  async updateItemStatus(
    organizationId: string,
    itemId: string,
    dto: UpdateKitchenItemDto,
  ) {
    const item = await this.prisma.orderItem.findFirst({
      where: { id: itemId, order: { organizationId } },
      include: { order: true },
    });
    if (!item) throw new NotFoundException('Order item not found');

    const updated = await this.prisma.orderItem.update({
      where: { id: itemId },
      data: { kitchenStatus: dto.status },
      include: { product: true, order: { include: { table: true } } },
    });

    const allItems = await this.prisma.orderItem.findMany({
      where: { orderId: item.orderId },
    });
    const allReady = allItems.every(
      (i) => i.kitchenStatus === 'READY' || i.kitchenStatus === 'SERVED',
    );
    const allServed = allItems.every((i) => i.kitchenStatus === 'SERVED');

    let orderStatus = item.order.status;
    if (allServed) orderStatus = 'READY';
    else if (allReady) orderStatus = 'READY';
    else if (dto.status === 'COOKING' || dto.status === 'PENDING') orderStatus = 'IN_PROGRESS';

    if (orderStatus !== item.order.status) {
      await this.prisma.order.update({
        where: { id: item.orderId },
        data: { status: orderStatus },
      });
    }

    this.realtime.emitKitchenUpdate(item.order.outletId, updated);
    return updated;
  }
}
