import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@cade/db';
import { PrismaService } from '../prisma/prisma.service';
import { CacheService } from '../cache/cache.service';
import {
  CreateProductDto,
  CreateRecipeDto,
  UpdateProductDto,
  createCategorySchema,
  createModifierGroupSchema,
  updateProductSchema,
  linkProductModifiersSchema,
} from '@cade/shared';

@Injectable()
export class CatalogService {
  constructor(
    private prisma: PrismaService,
    private cache: CacheService,
  ) {}

  async getCategories(organizationId: string) {
    const cacheKey = `catalog:categories:${organizationId}`;
    const cached = await this.cache.get<Awaited<ReturnType<typeof this.fetchCategories>>>(cacheKey);
    if (cached) return cached;

    const data = await this.fetchCategories(organizationId);
    await this.cache.set(cacheKey, data, 300);
    return data;
  }

  private fetchCategories(organizationId: string) {
    return this.prisma.category.findMany({
      where: { organizationId },
      include: { children: true, _count: { select: { products: true } } },
      orderBy: { sortOrder: 'asc' },
    });
  }

  async createCategory(organizationId: string, body: unknown) {
    const dto = createCategorySchema.parse(body);
    const result = await this.prisma.category.create({
      data: { organizationId, ...dto },
    });
    await this.cache.del(`catalog:categories:${organizationId}`);
    return result;
  }

  async updateCategory(organizationId: string, id: string, body: unknown) {
    const dto = createCategorySchema.partial().parse(body);
    const cat = await this.prisma.category.findFirst({ where: { id, organizationId } });
    if (!cat) throw new NotFoundException();
    const result = await this.prisma.category.update({ where: { id }, data: dto });
    await this.cache.del(`catalog:categories:${organizationId}`);
    return result;
  }

  async deleteCategory(organizationId: string, id: string) {
    const cat = await this.prisma.category.findFirst({ where: { id, organizationId } });
    if (!cat) throw new NotFoundException();
    await this.prisma.category.delete({ where: { id } });
    await this.cache.del(`catalog:categories:${organizationId}`);
    return { ok: true };
  }

  async getModifierGroups(organizationId: string) {
    return this.prisma.modifierGroup.findMany({
      where: { organizationId },
      include: { modifiers: { orderBy: { sortOrder: 'asc' } } },
      orderBy: { name: 'asc' },
    });
  }

  async linkProductModifiers(organizationId: string, productId: string, body: unknown) {
    const { groupIds } = linkProductModifiersSchema.parse(body);
    const product = await this.prisma.product.findFirst({ where: { id: productId, organizationId } });
    if (!product) throw new NotFoundException();

    await this.prisma.productModifierGroup.deleteMany({ where: { productId } });
    if (groupIds.length) {
      await this.prisma.productModifierGroup.createMany({
        data: groupIds.map((groupId: string) => ({ productId, groupId })),
      });
    }
    await this.cache.delByPattern(`catalog:products:${organizationId}:*`);
    return this.fetchProducts(organizationId);
  }

  async getProducts(organizationId: string, outletId?: string) {
    const cacheKey = `catalog:products:${organizationId}:${outletId ?? 'all'}`;
    const cached = await this.cache.get<Awaited<ReturnType<typeof this.fetchProducts>>>(cacheKey);
    if (cached) return cached;

    const data = await this.fetchProducts(organizationId, outletId);
    await this.cache.set(cacheKey, data, 300);
    return data;
  }

  private fetchProducts(organizationId: string, outletId?: string) {
    return this.prisma.product.findMany({
      where: { organizationId },
      include: {
        category: true,
        prices: outletId ? { where: { outletId } } : true,
        recipe: { include: { items: { include: { ingredient: true } } } },
        modifierLinks: { include: { group: { include: { modifiers: true } } } },
      },
      orderBy: { name: 'asc' },
    });
  }

  async createProduct(organizationId: string, dto: CreateProductDto) {
    const { price, outletId, ...data } = dto;
    const result = await this.prisma.product.create({
      data: {
        organizationId,
        ...data,
        costPrice: data.costPrice ?? 0,
        prices: price
          ? { create: [{ price, outletId: outletId ?? null }] }
          : undefined,
      },
      include: { prices: true, category: true },
    });
    await this.cache.delByPattern(`catalog:products:${organizationId}:*`);
    return result;
  }

  async updateProduct(organizationId: string, productId: string, body: unknown) {
    const dto = updateProductSchema.parse(body) as UpdateProductDto;
    const product = await this.prisma.product.findFirst({ where: { id: productId, organizationId } });
    if (!product) throw new NotFoundException();

    const { price, outletId, ...data } = dto;
    const result = await this.prisma.product.update({
      where: { id: productId },
      data,
      include: { prices: true, category: true, recipe: { include: { items: { include: { ingredient: true } } } } },
    });

    if (price !== undefined) {
      await this.updateProductPrice(organizationId, productId, outletId ?? null, price);
    }

    await this.cache.delByPattern(`catalog:products:${organizationId}:*`);
    return result;
  }

  async deleteProduct(organizationId: string, productId: string) {
    const product = await this.prisma.product.findFirst({ where: { id: productId, organizationId } });
    if (!product) throw new NotFoundException();
    await this.prisma.product.update({ where: { id: productId }, data: { isActive: false } });
    await this.cache.delByPattern(`catalog:products:${organizationId}:*`);
    return { ok: true };
  }

  async createRecipe(organizationId: string, dto: CreateRecipeDto) {
    const product = await this.prisma.product.findFirst({
      where: { id: dto.productId, organizationId },
    });
    if (!product) throw new NotFoundException('Product not found');

    return this.prisma.recipe.upsert({
      where: { productId: dto.productId },
      create: {
        organizationId,
        productId: dto.productId,
        yieldAmount: dto.yieldAmount ?? 1,
        yieldUnit: dto.yieldUnit ?? 'порц',
        instructions: dto.instructions,
        items: {
          create: dto.items.map((item) => ({
            ingredientId: item.ingredientId,
            quantity: item.quantity,
            unit: item.unit ?? 'г',
          })),
        },
      },
      update: {
        yieldAmount: dto.yieldAmount ?? 1,
        yieldUnit: dto.yieldUnit,
        instructions: dto.instructions,
        items: {
          deleteMany: {},
          create: dto.items.map((item) => ({
            ingredientId: item.ingredientId,
            quantity: item.quantity,
            unit: item.unit ?? 'г',
          })),
        },
      },
      include: { items: { include: { ingredient: true } } },
    });
  }

  async createModifierGroup(organizationId: string, body: unknown) {
    const dto = createModifierGroupSchema.parse(body);
    return this.prisma.modifierGroup.create({
      data: {
        organizationId,
        name: dto.name,
        minSelect: dto.minSelect ?? 0,
        maxSelect: dto.maxSelect ?? 1,
        isRequired: dto.isRequired ?? false,
        modifiers: dto.modifiers?.length
          ? { create: dto.modifiers.map((m, i) => ({ name: m.name, price: m.price ?? 0, sortOrder: i })) }
          : undefined,
      },
      include: { modifiers: true },
    });
  }

  async updateProductPrice(
    organizationId: string,
    productId: string,
    outletId: string | null,
    price: number,
  ) {
    const product = await this.prisma.product.findFirst({
      where: { id: productId, organizationId },
    });
    if (!product) throw new NotFoundException();

    const existing = await this.prisma.productPrice.findFirst({
      where: { productId, outletId },
    });

    if (existing) {
      return this.prisma.productPrice.update({
        where: { id: existing.id },
        data: { price },
      });
    }

    return this.prisma.productPrice.create({
      data: { productId, outletId, price },
    });
  }
}
