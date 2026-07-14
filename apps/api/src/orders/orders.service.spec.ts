import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@cade/db';
import { ZodError } from 'zod';
import { OrdersService } from './orders.service';
import { PrismaService } from '../prisma/prisma.service';
import { WarehouseService } from '../warehouse/warehouse.service';
import { CrmService } from '../crm/crm.service';
import { FinanceService } from '../finance/finance.service';
import { RealtimeGateway } from '../realtime/realtime.gateway';
import { payOrderSchema, createOrderSchema } from '@cade/shared';
import { AllExceptionsFilter } from '../common/filters/all-exceptions.filter';
import { ArgumentsHost, HttpStatus } from '@nestjs/common';

describe('OrdersService', () => {
  let service: OrdersService;
  let prisma: {
    order: {
      findFirst: jest.Mock;
      findFirstOrThrow: jest.Mock;
      update: jest.Mock;
      updateMany: jest.Mock;
      count: jest.Mock;
      findMany: jest.Mock;
      create: jest.Mock;
    };
    outlet: { findFirst: jest.Mock; findUnique: jest.Mock };
    discount: { findFirst: jest.Mock };
    customer: { findFirst: jest.Mock };
    shift: { findFirst: jest.Mock; update: jest.Mock; create: jest.Mock };
    payment: { createMany: jest.Mock };
    paymentType: { findMany: jest.Mock };
    product: { findFirst: jest.Mock };
    table: { findFirst: jest.Mock };
    $transaction: jest.Mock;
    $executeRaw: jest.Mock;
  };
  let warehouse: { deductForOrder: jest.Mock };
  let finance: { recordOrderIncome: jest.Mock };
  let crm: { benefitsFor: jest.Mock; settleOrderLoyalty: jest.Mock };

  beforeEach(async () => {
    prisma = {
      order: {
        findFirst: jest.fn(),
        findFirstOrThrow: jest.fn(),
        update: jest.fn(),
        updateMany: jest.fn(),
        count: jest.fn(),
        findMany: jest.fn(),
        create: jest.fn(),
      },
      outlet: { findFirst: jest.fn(), findUnique: jest.fn() },
      discount: { findFirst: jest.fn() },
      customer: { findFirst: jest.fn() },
      shift: { findFirst: jest.fn(), update: jest.fn(), create: jest.fn() },
      payment: { createMany: jest.fn() },
      paymentType: { findMany: jest.fn() },
      product: { findFirst: jest.fn() },
      table: { findFirst: jest.fn() },
      $transaction: jest.fn((fn) => fn(prisma)),
      $executeRaw: jest.fn(),
    };
    warehouse = { deductForOrder: jest.fn() };
    finance = { recordOrderIncome: jest.fn() };
    crm = { benefitsFor: jest.fn(), settleOrderLoyalty: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        OrdersService,
        { provide: PrismaService, useValue: prisma },
        { provide: WarehouseService, useValue: warehouse },
        { provide: CrmService, useValue: crm },
        { provide: FinanceService, useValue: finance },
        { provide: RealtimeGateway, useValue: { emitOrderUpdate: jest.fn(), emitKitchenUpdate: jest.fn() } },
      ],
    }).compile();

    service = module.get(OrdersService);
  });

  describe('pay', () => {
    it('rejects payment when sum does not match total', async () => {
      prisma.paymentType.findMany.mockResolvedValue([{ id: 'cash' }]);
      prisma.order.findFirst.mockResolvedValue({
        id: 'order-1',
        organizationId: 'org-1',
        outletId: 'outlet-1',
        status: 'DRAFT',
        subtotal: new Prisma.Decimal(100),
        shiftId: 'shift-1',
        items: [{ id: 'i1', productId: 'p1', quantity: 1 }],
        payments: [],
        customerId: null,
      });
      prisma.shift.findFirst.mockResolvedValue({
        id: 'shift-1',
        status: 'OPEN',
        outletId: 'outlet-1',
      });
      prisma.outlet.findFirst.mockResolvedValue({ id: 'outlet-1', warehouse: null });

      await expect(
        service.pay('org-1', 'order-1', {
          payments: [{ paymentTypeId: 'cash', amount: 50 }],
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects paying already paid order', async () => {
      prisma.paymentType.findMany.mockResolvedValue([{ id: 'cash' }]);
      prisma.order.findFirst.mockResolvedValue({
        id: 'order-1',
        organizationId: 'org-1',
        outletId: 'outlet-1',
        status: 'PAID',
        subtotal: new Prisma.Decimal(100),
        items: [{ id: 'i1' }],
        payments: [],
      });

      await expect(
        service.pay('org-1', 'order-1', {
          payments: [{ paymentTypeId: 'cash', amount: 100 }],
        }),
      ).rejects.toThrow(BadRequestException);
    });

    it('rejects paying cancelled order', async () => {
      prisma.paymentType.findMany.mockResolvedValue([{ id: 'cash' }]);
      prisma.order.findFirst.mockResolvedValue({
        id: 'order-1',
        organizationId: 'org-1',
        outletId: 'outlet-1',
        status: 'CANCELLED',
        subtotal: new Prisma.Decimal(100),
        items: [{ id: 'i1' }],
        payments: [],
      });

      await expect(
        service.pay('org-1', 'order-1', {
          payments: [{ paymentTypeId: 'cash', amount: 100 }],
        }),
      ).rejects.toThrow(/not payable/i);
    });

    it('uses atomic claim so concurrent pay fails the second time', async () => {
      prisma.paymentType.findMany.mockResolvedValue([{ id: 'cash' }]);
      prisma.order.findFirst.mockResolvedValue({
        id: 'order-1',
        organizationId: 'org-1',
        outletId: 'outlet-1',
        status: 'DRAFT',
        subtotal: new Prisma.Decimal(100),
        discountAmount: new Prisma.Decimal(0),
        shiftId: 'shift-1',
        items: [{ id: 'i1', productId: 'p1', quantity: 1 }],
        payments: [],
        customerId: null,
      });
      prisma.shift.findFirst.mockResolvedValue({
        id: 'shift-1',
        status: 'OPEN',
        outletId: 'outlet-1',
      });
      prisma.outlet.findFirst.mockResolvedValue({ id: 'outlet-1', warehouse: null });
      prisma.order.updateMany.mockResolvedValue({ count: 0 });

      await expect(
        service.pay('org-1', 'order-1', {
          payments: [{ paymentTypeId: 'cash', amount: 100 }],
        }),
      ).rejects.toThrow(/already paid|not payable/i);
    });
  });

  describe('buildOrderItems / create scoping', () => {
    it('rejects product from another organization', async () => {
      prisma.outlet.findFirst.mockResolvedValue({
        id: 'outlet-1',
        organizationId: 'org-1',
        warehouse: null,
      });
      prisma.shift.findFirst.mockResolvedValue({ id: 'shift-1', status: 'OPEN' });
      prisma.product.findFirst.mockResolvedValue(null);

      await expect(
        service.create('org-1', 'user-1', {
          outletId: 'outlet-1',
          shiftId: 'shift-1',
          items: [{ productId: 'foreign-product', quantity: 1 }],
        }),
      ).rejects.toThrow(NotFoundException);

      expect(prisma.product.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ organizationId: 'org-1', isActive: true }),
        }),
      );
    });
  });

  describe('findAll', () => {
    it('returns paginated orders', async () => {
      prisma.order.findMany.mockResolvedValue([{ id: 'o1' }]);
      prisma.order.count.mockResolvedValue(1);

      const result = await service.findAll('org-1', undefined, undefined, 1, 20);

      expect(result.meta.total).toBe(1);
      expect(result.data).toHaveLength(1);
      expect(prisma.order.findMany).toHaveBeenCalledWith(
        expect.objectContaining({ skip: 0, take: 20 }),
      );
    });
  });
});

describe('shared Zod schemas', () => {
  it('rejects empty order items', () => {
    expect(() =>
      createOrderSchema.parse({
        outletId: 'o1',
        items: [],
      }),
    ).toThrow(ZodError);
  });

  it('rejects empty payments', () => {
    expect(() => payOrderSchema.parse({ payments: [] })).toThrow(ZodError);
  });
});

describe('AllExceptionsFilter Zod mapping', () => {
  it('maps ZodError to 400', () => {
    const filter = new AllExceptionsFilter();
    const json = jest.fn();
    const status = jest.fn().mockReturnValue({ json });
    const host = {
      switchToHttp: () => ({
        getResponse: () => ({ status }),
      }),
    } as unknown as ArgumentsHost;

    try {
      payOrderSchema.parse({ payments: [] });
    } catch (err) {
      filter.catch(err, host);
    }

    expect(status).toHaveBeenCalledWith(HttpStatus.BAD_REQUEST);
    expect(json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 400,
        error: 'Validation Error',
      }),
    );
  });
});
