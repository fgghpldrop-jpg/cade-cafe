import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@cade/db';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateReservationDto } from '@cade/shared';

@Injectable()
export class ReservationsService {
  constructor(private prisma: PrismaService) {}

  findAll(
    organizationId: string,
    filters: { outletId?: string; status?: string; from?: string; to?: string },
  ) {
    const where: Prisma.ReservationWhereInput = {
      organizationId,
      ...(filters.outletId ? { outletId: filters.outletId } : {}),
      ...(filters.status ? { status: filters.status as never } : {}),
      ...(filters.from || filters.to
        ? {
            reservedAt: {
              ...(filters.from ? { gte: new Date(filters.from) } : {}),
              ...(filters.to ? { lte: new Date(filters.to) } : {}),
            },
          }
        : {}),
    };

    return this.prisma.reservation.findMany({
      where,
      include: {
        outlet: { select: { id: true, name: true } },
        table: { select: { id: true, name: true } },
        customer: { select: { id: true, name: true, phone: true } },
      },
      orderBy: { reservedAt: 'asc' },
    });
  }

  async create(organizationId: string, dto: CreateReservationDto) {
    const outlet = await this.prisma.outlet.findFirst({
      where: { id: dto.outletId, organizationId },
    });
    if (!outlet) throw new NotFoundException('Outlet not found');

    return this.prisma.reservation.create({
      data: {
        organizationId,
        outletId: dto.outletId,
        tableId: dto.tableId || null,
        customerId: dto.customerId || null,
        guestName: dto.guestName,
        phone: dto.phone,
        guestsCount: dto.guestsCount ?? 2,
        reservedAt: dto.reservedAt,
        durationMin: dto.durationMin ?? 120,
        comment: dto.comment,
      },
      include: { table: true, outlet: { select: { name: true } } },
    });
  }

  async updateStatus(organizationId: string, id: string, status: string) {
    const reservation = await this.prisma.reservation.findFirst({ where: { id, organizationId } });
    if (!reservation) throw new NotFoundException('Reservation not found');
    return this.prisma.reservation.update({
      where: { id },
      data: { status: status as never },
    });
  }
}
