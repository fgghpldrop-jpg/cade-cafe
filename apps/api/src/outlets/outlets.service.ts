import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateOutletDto, UpdateOutletDto, createHallSchema, createTableSchema } from '@cade/shared';

@Injectable()
export class OutletsService {
  constructor(private prisma: PrismaService) {}

  async findAll(organizationId: string) {
    return this.prisma.outlet.findMany({
      where: { organizationId },
      include: {
        warehouse: true,
        halls: { include: { tables: true } },
        _count: { select: { orders: true } },
      },
      orderBy: { name: 'asc' },
    });
  }

  async findOne(organizationId: string, id: string) {
    const outlet = await this.prisma.outlet.findFirst({
      where: { id, organizationId },
      include: {
        warehouse: true,
        halls: { include: { tables: true }, orderBy: { sortOrder: 'asc' } },
      },
    });
    if (!outlet) throw new NotFoundException('Outlet not found');
    return outlet;
  }

  async create(organizationId: string, dto: CreateOutletDto) {
    return this.prisma.outlet.create({
      data: {
        organizationId,
        name: dto.name,
        address: dto.address,
        phone: dto.phone,
        warehouse: {
          create: {
            organizationId,
            name: `Склад ${dto.name}`,
          },
        },
      },
      include: { warehouse: true },
    });
  }

  async update(organizationId: string, id: string, dto: UpdateOutletDto) {
    await this.findOne(organizationId, id);
    return this.prisma.outlet.update({
      where: { id },
      data: dto,
    });
  }

  async createHall(organizationId: string, body: unknown) {
    const dto = createHallSchema.parse(body);
    await this.findOne(organizationId, dto.outletId);
    return this.prisma.hall.create({
      data: {
        organizationId,
        outletId: dto.outletId,
        name: dto.name,
        sortOrder: dto.sortOrder ?? 0,
      },
    });
  }

  async createTable(organizationId: string, body: unknown) {
    const dto = createTableSchema.parse(body);
    const hall = await this.prisma.hall.findFirst({
      where: { id: dto.hallId, organizationId },
    });
    if (!hall) throw new NotFoundException('Hall not found');

    return this.prisma.table.create({
      data: {
        hallId: dto.hallId,
        name: dto.name,
        seats: dto.seats ?? 4,
        posX: dto.posX ?? 0,
        posY: dto.posY ?? 0,
      },
    });
  }

  async getFloor(organizationId: string, outletId: string) {
    const outlet = await this.findOne(organizationId, outletId);

    const openOrders = await this.prisma.order.findMany({
      where: {
        organizationId,
        outletId,
        tableId: { not: null },
        status: { in: ['DRAFT', 'PENDING', 'IN_PROGRESS', 'READY'] },
      },
      include: {
        items: { select: { id: true, name: true, quantity: true, total: true } },
        cashier: { select: { id: true, firstName: true, lastName: true } },
      },
      orderBy: { createdAt: 'desc' },
    });

    const orderByTable = new Map<string, (typeof openOrders)[number]>();
    for (const order of openOrders) {
      if (order.tableId && !orderByTable.has(order.tableId)) {
        orderByTable.set(order.tableId, order);
      }
    }

    return {
      outlet: { id: outlet.id, name: outlet.name },
      halls: outlet.halls.map((hall) => ({
        id: hall.id,
        name: hall.name,
        sortOrder: hall.sortOrder,
        tables: hall.tables.map((table) => {
          const order = orderByTable.get(table.id);
          return {
            id: table.id,
            name: table.name,
            seats: table.seats,
            posX: table.posX,
            posY: table.posY,
            isActive: table.isActive,
            status: order ? ('OCCUPIED' as const) : ('FREE' as const),
            currentOrder: order
              ? {
                  id: order.id,
                  status: order.status,
                  total: order.total,
                  subtotal: order.subtotal,
                  createdAt: order.createdAt,
                  itemCount: order.items.length,
                  cashier: order.cashier,
                }
              : null,
          };
        }),
      })),
    };
  }
}
