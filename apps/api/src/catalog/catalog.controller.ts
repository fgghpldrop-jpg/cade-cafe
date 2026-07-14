import { Body, Controller, Delete, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { CatalogService } from './catalog.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { RequirePermissions } from '../common/decorators/permissions.decorator';
import {
  createProductSchema,
  createRecipeSchema,
  createCategorySchema,
  updateProductSchema,
} from '@cade/shared';

@ApiTags('catalog')
@ApiBearerAuth()
@Controller('catalog')
export class CatalogController {
  constructor(private catalog: CatalogService) {}

  @Get('categories')
  @RequirePermissions('catalog:read')
  getCategories(@CurrentUser('organizationId') orgId: string) {
    return this.catalog.getCategories(orgId);
  }

  @Post('categories')
  @RequirePermissions('catalog:write')
  createCategory(@CurrentUser('organizationId') orgId: string, @Body() body: unknown) {
    return this.catalog.createCategory(orgId, body);
  }

  @Patch('categories/:id')
  @RequirePermissions('catalog:write')
  updateCategory(
    @CurrentUser('organizationId') orgId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.catalog.updateCategory(orgId, id, body);
  }

  @Delete('categories/:id')
  @RequirePermissions('catalog:write')
  deleteCategory(@CurrentUser('organizationId') orgId: string, @Param('id') id: string) {
    return this.catalog.deleteCategory(orgId, id);
  }

  @Get('products')
  @RequirePermissions('catalog:read')
  getProducts(
    @CurrentUser('organizationId') orgId: string,
    @Query('outletId') outletId?: string,
  ) {
    return this.catalog.getProducts(orgId, outletId);
  }

  @Post('products')
  @RequirePermissions('catalog:write')
  createProduct(@CurrentUser('organizationId') orgId: string, @Body() body: unknown) {
    return this.catalog.createProduct(orgId, createProductSchema.parse(body));
  }

  @Patch('products/:id')
  @RequirePermissions('catalog:write')
  updateProduct(
    @CurrentUser('organizationId') orgId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.catalog.updateProduct(orgId, id, body);
  }

  @Delete('products/:id')
  @RequirePermissions('catalog:write')
  deleteProduct(@CurrentUser('organizationId') orgId: string, @Param('id') id: string) {
    return this.catalog.deleteProduct(orgId, id);
  }

  @Post('recipes')
  @RequirePermissions('catalog:write')
  createRecipe(@CurrentUser('organizationId') orgId: string, @Body() body: unknown) {
    return this.catalog.createRecipe(orgId, createRecipeSchema.parse(body));
  }

  @Get('modifier-groups')
  @RequirePermissions('catalog:read')
  getModifierGroups(@CurrentUser('organizationId') orgId: string) {
    return this.catalog.getModifierGroups(orgId);
  }

  @Post('modifier-groups')
  @RequirePermissions('catalog:write')
  createModifierGroup(@CurrentUser('organizationId') orgId: string, @Body() body: unknown) {
    return this.catalog.createModifierGroup(orgId, body);
  }

  @Post('products/:id/modifiers')
  @RequirePermissions('catalog:write')
  linkModifiers(
    @CurrentUser('organizationId') orgId: string,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.catalog.linkProductModifiers(orgId, id, body);
  }

  @Patch('products/:id/price')
  @RequirePermissions('catalog:write')
  updatePrice(
    @CurrentUser('organizationId') orgId: string,
    @Param('id') productId: string,
    @Body() body: { outletId?: string; price: number },
  ) {
    return this.catalog.updateProductPrice(orgId, productId, body.outletId ?? null, body.price);
  }
}
