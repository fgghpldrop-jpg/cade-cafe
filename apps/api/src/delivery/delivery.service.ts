import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { OrdersService } from '../orders/orders.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { JobsService } from '../jobs/jobs.service';
import { CreateDeliveryOrderDto, UpdateDeliveryStatusDto } from '@cade/shared';
import { randomBytes, createHash } from 'crypto';

@Injectable()
export class DeliveryService {
  constructor(
    private prisma: PrismaService,
    private orders: OrdersService,
    private realtime: RealtimeGateway,
    private jobs: JobsService,
  ) {}

  async findAll(organizationId: string, outletId?: string, status?: string) {
    return this.prisma.deliveryOrder.findMany({
      where: {
        organizationId,
        ...(outletId ? { outletId } : {}),
        ...(status ? { status: status as never } : {}),
      },
      include: {
        order: { include: { items: true } },
        courier: { select: { id: true, firstName: true, lastName: true } },
        outlet: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  private async resolveUserId(organizationId: string, userId: string) {
    if (userId !== 'system') return userId;
    const owner = await this.prisma.user.findFirst({
      where: { organizationId, isOwner: true, isActive: true },
    });
    if (!owner) throw new NotFoundException('No owner user for organization');
    return owner.id;
  }

  async create(organizationId: string, userId: string, dto: CreateDeliveryOrderDto) {
    const resolvedUserId = await this.resolveUserId(organizationId, userId);
    const order = await this.orders.create(organizationId, resolvedUserId, {
      outletId: dto.outletId,
      type: 'DELIVERY',
      clientOrderId: dto.externalId,
      items: dto.items,
      comment: dto.comment,
    });

    const delivery = await this.prisma.deliveryOrder.create({
      data: {
        organizationId,
        orderId: order.id,
        outletId: dto.outletId,
        customerName: dto.customerName,
        customerPhone: dto.customerPhone,
        address: dto.address,
        comment: dto.comment,
        externalId: dto.externalId,
        status: 'PENDING',
      },
      include: { order: { include: { items: true } } },
    });

    this.realtime.emitDeliveryUpdate(dto.outletId, delivery);
    await this.dispatchWebhooks(organizationId, 'delivery.created', delivery);
    return delivery;
  }

  async updateStatus(organizationId: string, id: string, dto: UpdateDeliveryStatusDto) {
    const delivery = await this.prisma.deliveryOrder.findFirst({
      where: { id, organizationId },
    });
    if (!delivery) throw new NotFoundException();

    const updated = await this.prisma.deliveryOrder.update({
      where: { id },
      data: {
        status: dto.status,
        courierId: dto.courierId,
        cancelReason: dto.cancelReason,
        deliveredAt: dto.status === 'DELIVERED' ? new Date() : undefined,
      },
      include: { order: true, courier: true },
    });

    if (dto.status === 'DELIVERED') {
      await this.prisma.order.update({
        where: { id: delivery.orderId },
        data: { status: 'PAID' },
      });
    }

    this.realtime.emitDeliveryUpdate(delivery.outletId, updated);
    await this.dispatchWebhooks(organizationId, 'delivery.status_changed', updated);
    return updated;
  }

  async validateApiKey(apiKey: string) {
    const prefix = apiKey.slice(0, 8);
    const hash = createHash('sha256').update(apiKey).digest('hex');

    const key = await this.prisma.apiKey.findFirst({
      where: { prefix, keyHash: hash, isActive: true },
    });

    if (key) {
      await this.prisma.apiKey.update({
        where: { id: key.id },
        data: { lastUsedAt: new Date() },
      });
    }

    return key;
  }

  async createApiKey(organizationId: string, name: string, scopes: string[]) {
    const rawKey = `cade_${randomBytes(24).toString('hex')}`;
    const prefix = rawKey.slice(0, 8);
    const keyHash = createHash('sha256').update(rawKey).digest('hex');

    await this.prisma.apiKey.create({
      data: { organizationId, name, prefix, keyHash, scopes },
    });

    return { apiKey: rawKey, prefix, scopes };
  }

  async createWebhook(organizationId: string, url: string, events: string[]) {
    const secret = randomBytes(32).toString('hex');
    return this.prisma.webhook.create({
      data: { organizationId, url, events, secret },
    });
  }

  private async dispatchWebhooks(organizationId: string, event: string, payload: unknown) {
    const webhooks = await this.prisma.webhook.findMany({
      where: { organizationId, isActive: true, events: { has: event } },
    });

    for (const webhook of webhooks) {
      await this.jobs.enqueueWebhook({
        url: webhook.url,
        event,
        payload,
        secret: webhook.secret,
      });
    }
  }
}