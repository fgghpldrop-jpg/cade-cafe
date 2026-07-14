import { Injectable, NotFoundException } from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service';

import { RealtimeGateway } from '../realtime/realtime.gateway';

import { PublicOrderDto } from '@cade/shared';



@Injectable()

export class PublicService {

  constructor(

    private prisma: PrismaService,

    private realtime: RealtimeGateway,

  ) {}



  async menu(slug: string, outletId?: string) {

    const org = await this.prisma.organization.findUnique({

      where: { slug },

      select: {

        id: true,

        name: true,

        currency: true,

        menuLogoUrl: true,

        menuPrimaryColor: true,

        menuShowPrices: true,

      },

    });

    if (!org) throw new NotFoundException('Organization not found');



    const outlets = await this.prisma.outlet.findMany({

      where: { organizationId: org.id, isActive: true },

      select: { id: true, name: true },

    });



    const [categories, products] = await Promise.all([

      this.prisma.category.findMany({

        where: { organizationId: org.id, isActive: true },

        orderBy: { sortOrder: 'asc' },

        select: { id: true, name: true, parentId: true, sortOrder: true },

      }),

      this.prisma.product.findMany({

        where: {

          organizationId: org.id,

          isActive: true,

          type: { in: ['DISH', 'PRODUCT'] },

        },

        select: {

          id: true,

          name: true,

          description: true,

          imageUrl: true,

          unit: true,

          categoryId: true,

          prices: {

            ...(outletId ? { where: { OR: [{ outletId }, { outletId: null }] } } : {}),

            select: { price: true, outletId: true },

          },

        },

        orderBy: { name: 'asc' },

      }),

    ]);



    const items = products

      .map((p) => {

        const price =

          p.prices.find((pr) => outletId && pr.outletId === outletId)?.price ??

          p.prices.find((pr) => pr.outletId === null)?.price ??

          p.prices[0]?.price ??

          null;

        return {

          id: p.id,

          name: p.name,

          description: p.description,

          imageUrl: p.imageUrl,

          unit: p.unit,

          categoryId: p.categoryId,

          price: price ? Number(price) : null,

        };

      })

      .filter((p) => p.price !== null);



    const usedCategoryIds = new Set(items.map((i) => i.categoryId));

    const menuCategories = categories

      .filter((c) => usedCategoryIds.has(c.id))

      .map((c) => ({

        id: c.id,

        name: c.name,

        items: items.filter((i) => i.categoryId === c.id),

      }));



    const uncategorized = items.filter((i) => !i.categoryId);

    if (uncategorized.length) {

      menuCategories.push({ id: 'none', name: 'Прочее', items: uncategorized });

    }



    return {

      organization: {

        name: org.name,

        currency: org.currency,

        menuLogoUrl: org.menuLogoUrl,

        menuPrimaryColor: org.menuPrimaryColor,

        menuShowPrices: org.menuShowPrices,

      },

      outlets,

      categories: menuCategories,

    };

  }



  async createOrder(slug: string, dto: PublicOrderDto) {

    const org = await this.prisma.organization.findUnique({ where: { slug } });

    if (!org) throw new NotFoundException('Organization not found');



    const outlet = await this.prisma.outlet.findFirst({

      where: { id: dto.outletId, organizationId: org.id, isActive: true },

    });

    if (!outlet) throw new NotFoundException('Outlet not found');



    let customerId: string | undefined;

    if (dto.customerPhone) {

      const customer = await this.prisma.customer.upsert({

        where: { organizationId_phone: { organizationId: org.id, phone: dto.customerPhone } },

        create: {

          organizationId: org.id,

          phone: dto.customerPhone,

          name: dto.customerName ?? dto.customerPhone,

        },

        update: { name: dto.customerName ?? undefined },

      });

      customerId = customer.id;

    }



    const products = await this.prisma.product.findMany({

      where: { id: { in: dto.items.map((i) => i.productId) }, organizationId: org.id },

      include: { prices: { where: { OR: [{ outletId: dto.outletId }, { outletId: null }] } } },

    });



    let subtotal = 0;

    const orderItems = dto.items.map((item) => {

      const product = products.find((p) => p.id === item.productId);

      if (!product) throw new NotFoundException(`Product ${item.productId} not found`);

      const price =

        product.prices.find((p) => p.outletId === dto.outletId)?.price ??

        product.prices.find((p) => !p.outletId)?.price ??

        0;

      const unitPrice = Number(price);

      const total = unitPrice * item.quantity;

      subtotal += total;

      return {

        productId: product.id,

        name: product.name,

        quantity: item.quantity,

        unitPrice,

        total,

        comment: item.comment,

      };

    });



    const order = await this.prisma.order.create({

      data: {

        organizationId: org.id,

        outletId: dto.outletId,

        tableId: dto.tableId,

        customerId,

        type: 'DINE_IN',

        status: 'PENDING',

        subtotal,

        total: subtotal,

        comment: dto.comment,

        items: { create: orderItems },

      },

      include: { items: true, table: true },

    });



    this.realtime.emitOrderUpdate(dto.outletId, order);

    this.realtime.emitKitchenUpdate(dto.outletId, order);

    return { orderId: order.id, status: order.status };

  }

}

