import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class MarketingService {
  constructor(private prisma: PrismaService) {}

  async getDiscounts(organizationId: string) {
    return this.prisma.discount.findMany({
      where: { organizationId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createDiscount(
    organizationId: string,
    data: {
      name: string;
      type: 'PERCENT' | 'FIXED' | 'HAPPY_HOUR';
      value: number;
      promoCode?: string;
      startAt?: Date;
      endAt?: Date;
      isActive?: boolean;
    },
  ) {
    return this.prisma.discount.create({
      data: {
        organizationId,
        ...data,
        isActive: data.isActive ?? true,
      },
    });
  }

  async updateDiscount(organizationId: string, id: string, data: Partial<{
    name: string;
    type: 'PERCENT' | 'FIXED' | 'HAPPY_HOUR';
    value: number;
    promoCode: string;
    startAt: Date;
    endAt: Date;
    isActive: boolean;
  }>) {
    const discount = await this.prisma.discount.findFirst({ where: { id, organizationId } });
    if (!discount) throw new Error('Discount not found');
    return this.prisma.discount.update({ where: { id }, data });
  }

  async deleteDiscount(organizationId: string, id: string) {
    const discount = await this.prisma.discount.findFirst({ where: { id, organizationId } });
    if (!discount) throw new Error('Discount not found');
    return this.prisma.discount.update({ where: { id }, data: { isActive: false } });
  }

  async getLoyaltyPrograms(organizationId: string) {
    return this.prisma.loyaltyProgram.findMany({
      where: { organizationId },
      include: { _count: { select: { members: true } } },
    });
  }

  async createLoyaltyProgram(
    organizationId: string,
    data: { name: string; pointsPerUnit?: number; redeemRate?: number; isActive?: boolean },
  ) {
    return this.prisma.loyaltyProgram.create({ data: { organizationId, ...data } });
  }

  async updateLoyaltyProgram(
    organizationId: string,
    id: string,
    data: Partial<{ name: string; pointsPerUnit: number; redeemRate: number; isActive: boolean }>,
  ) {
    const program = await this.prisma.loyaltyProgram.findFirst({ where: { id, organizationId } });
    if (!program) throw new Error('Program not found');
    return this.prisma.loyaltyProgram.update({ where: { id }, data });
  }

  async getMembers(programId: string, organizationId: string) {
    return this.prisma.loyaltyMember.findMany({
      where: { programId, program: { organizationId } },
      orderBy: { points: 'desc' },
    });
  }

  async addMember(programId: string, organizationId: string, phone: string, name?: string) {
    const program = await this.prisma.loyaltyProgram.findFirst({
      where: { id: programId, organizationId },
    });
    if (!program) throw new Error('Program not found');

    return this.prisma.loyaltyMember.upsert({
      where: { programId_phone: { programId, phone } },
      create: { programId, phone, name },
      update: { name },
    });
  }
}
