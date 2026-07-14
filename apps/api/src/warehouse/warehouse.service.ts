import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { Prisma } from '@cade/db';
import { PrismaService } from '../prisma/prisma.service';
import { CreateStockDocumentDto } from '@cade/shared';
import { paginate, paginationArgs } from '../common/dto/pagination.dto';
@Injectable()
export class WarehouseService {
  constructor(private prisma: PrismaService) {}

  async getWarehouses(organizationId: string) {
    return this.prisma.warehouse.findMany({
      where: { organizationId, isActive: true },
      include: { outlet: true },
    });
  }

  async getBalances(organizationId: string, warehouseId?: string) {
    return this.prisma.stockBalance.findMany({
      where: {
        warehouse: { organizationId, ...(warehouseId ? { id: warehouseId } : {}) },
      },
      include: { product: true, warehouse: true },
      orderBy: { product: { name: 'asc' } },
    });
  }

  async getDocuments(organizationId: string, page = 1, limit = 20) {
    const { skip, take, page: p, limit: l } = paginationArgs(page, limit);
    const where = { organizationId };

    const [data, total] = await Promise.all([
      this.prisma.stockDocument.findMany({
        where,
        include: { warehouse: true, items: { include: { product: true } } },
        orderBy: { createdAt: 'desc' },
        skip,
        take,
      }),
      this.prisma.stockDocument.count({ where }),
    ]);

    return paginate(data, total, p, l);
  }

  async createDocument(organizationId: string, dto: CreateStockDocumentDto) {
    const warehouse = await this.prisma.warehouse.findFirst({
      where: { id: dto.warehouseId, organizationId },
    });
    if (!warehouse) throw new NotFoundException('Warehouse not found');

    if (dto.type === 'TRANSFER') {
      if (!dto.targetWarehouseId) {
        throw new BadRequestException('targetWarehouseId is required for TRANSFER');
      }
      if (dto.targetWarehouseId === dto.warehouseId) {
        throw new BadRequestException('Source and target warehouses must differ');
      }
      const target = await this.prisma.warehouse.findFirst({
        where: { id: dto.targetWarehouseId, organizationId },
      });
      if (!target) throw new NotFoundException('Target warehouse not found');
    }

    return this.prisma.stockDocument.create({
      data: {
        organizationId,
        warehouseId: dto.warehouseId,
        targetWarehouseId: dto.type === 'TRANSFER' ? dto.targetWarehouseId : null,
        type: dto.type,
        comment: dto.comment,
        status: 'DRAFT',
        items: {
          create: dto.items.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
            unitCost: item.unitCost ?? 0,
          })),
        },
      },
      include: { items: { include: { product: true } } },
    });
  }

  async postDocument(organizationId: string, documentId: string) {
    const doc = await this.prisma.stockDocument.findFirst({
      where: { id: documentId, organizationId },
      include: { items: true },
    });
    if (!doc) throw new NotFoundException('Document not found');
    if (doc.status !== 'DRAFT') throw new BadRequestException('Document already posted');

    await this.prisma.$transaction(async (tx) => {
      for (const item of doc.items) {
        if (doc.type === 'INVENTORY') {
          await tx.stockBalance.upsert({
            where: {
              warehouseId_productId: {
                warehouseId: doc.warehouseId,
                productId: item.productId,
              },
            },
            create: {
              warehouseId: doc.warehouseId,
              productId: item.productId,
              quantity: item.quantity,
            },
            update: { quantity: item.quantity },
          });
        } else if (doc.type === 'TRANSFER') {
          // Списываем с исходного склада и приходуем на целевой.
          await this.adjustBalance(tx, doc.warehouseId, item.productId, item.quantity.neg(), true);
          if (doc.targetWarehouseId) {
            await this.adjustBalance(tx, doc.targetWarehouseId, item.productId, item.quantity);
          }
        } else {
          const delta = doc.type === 'RECEIPT' ? item.quantity : item.quantity.neg();
          await this.adjustBalance(tx, doc.warehouseId, item.productId, delta, true);
        }
      }

      await tx.stockDocument.update({
        where: { id: documentId },
        data: { status: 'POSTED', postedAt: new Date() },
      });
    });

    return this.prisma.stockDocument.findUnique({
      where: { id: documentId },
      include: { items: { include: { product: true } } },
    });
  }

  async deductForOrder(
    tx: Prisma.TransactionClient,
    organizationId: string,
    warehouseId: string,
    productId: string,
    quantity: Prisma.Decimal,
  ) {
    const recipe = await tx.recipe.findUnique({
      where: { productId },
      include: { items: true },
    });

    if (recipe) {
      for (const item of recipe.items) {
        const deductQty = item.quantity.mul(quantity).div(recipe.yieldAmount);
        await this.adjustBalance(tx, warehouseId, item.ingredientId, deductQty.neg());
      }
    } else {
      await this.adjustBalance(tx, warehouseId, productId, quantity.neg());
    }
  }

  private async adjustBalance(
    tx: Prisma.TransactionClient,
    warehouseId: string,
    productId: string,
    delta: Prisma.Decimal,
    guardNonNegative = false,
  ) {
    const balance = await tx.stockBalance.findUnique({
      where: { warehouseId_productId: { warehouseId, productId } },
    });
    const newQty = (balance?.quantity ?? new Prisma.Decimal(0)).add(delta);
    if (guardNonNegative && newQty.lessThan(0)) {
      throw new BadRequestException(`Insufficient stock for product ${productId}`);
    }

    await tx.stockBalance.upsert({
      where: { warehouseId_productId: { warehouseId, productId } },
      create: { warehouseId, productId, quantity: newQty },
      update: { quantity: newQty },
    });
  }

  // Отчёт «Движение по складу»: приход/расход по проведённым документам за период.
  async stockMovement(
    organizationId: string,
    filters: { warehouseId?: string; from?: string; to?: string },
  ) {
    const docs = await this.prisma.stockDocument.findMany({
      where: {
        organizationId,
        status: 'POSTED',
        ...(filters.warehouseId
          ? {
              OR: [
                { warehouseId: filters.warehouseId },
                { targetWarehouseId: filters.warehouseId },
              ],
            }
          : {}),
        ...(filters.from || filters.to
          ? {
              postedAt: {
                ...(filters.from ? { gte: new Date(filters.from) } : {}),
                ...(filters.to ? { lte: new Date(filters.to) } : {}),
              },
            }
          : {}),
      },
      include: { items: { include: { product: { select: { name: true, unit: true } } } } },
    });

    // Агрегируем приход/расход по товарам.
    const map = new Map<
      string,
      { productId: string; name: string; unit: string; incoming: number; outgoing: number }
    >();

    for (const doc of docs) {
      for (const item of doc.items) {
        const key = item.productId;
        const row =
          map.get(key) ??
          {
            productId: item.productId,
            name: item.product.name,
            unit: item.product.unit,
            incoming: 0,
            outgoing: 0,
          };
        const qty = Number(item.quantity);
        const wh = filters.warehouseId;

        if (doc.type === 'RECEIPT') row.incoming += qty;
        else if (doc.type === 'WRITE_OFF') row.outgoing += qty;
        else if (doc.type === 'TRANSFER') {
          // Для конкретного склада перемещение — это приход или расход в зависимости от роли.
          if (!wh || doc.warehouseId === wh) row.outgoing += qty;
          if (!wh || doc.targetWarehouseId === wh) row.incoming += qty;
        }
        map.set(key, row);
      }
    }

    return Array.from(map.values())
      .map((r) => ({ ...r, balance: Number((r.incoming - r.outgoing).toFixed(3)) }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }
}
