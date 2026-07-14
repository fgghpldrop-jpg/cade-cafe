import { z } from 'zod';

export const createCategorySchema = z.object({
  name: z.string().min(1),
  parentId: z.string().optional(),
  sortOrder: z.number().int().optional(),
});

export const createProductSchema = z.object({
  name: z.string().min(1),
  categoryId: z.string().optional(),
  description: z.string().optional(),
  sku: z.string().optional(),
  barcode: z.string().optional(),
  type: z.enum(['DISH', 'PRODUCT', 'SEMI_FINISHED', 'INGREDIENT']).optional(),
  unit: z.string().optional(),
  costPrice: z.number().min(0).optional(),
  price: z.number().min(0).optional(),
  outletId: z.string().optional(),
});

export const createRecipeSchema = z.object({
  productId: z.string(),
  yieldAmount: z.number().positive().optional(),
  yieldUnit: z.string().optional(),
  instructions: z.string().optional(),
  items: z.array(
    z.object({
      ingredientId: z.string(),
      quantity: z.number().positive(),
      unit: z.string().optional(),
    }),
  ),
});

export const createModifierGroupSchema = z.object({
  name: z.string().min(1),
  minSelect: z.number().int().min(0).optional(),
  maxSelect: z.number().int().min(1).optional(),
  isRequired: z.boolean().optional(),
  modifiers: z
    .array(
      z.object({
        name: z.string().min(1),
        price: z.number().min(0).optional(),
      }),
    )
    .optional(),
});

export const updateProductSchema = createProductSchema.partial().extend({
  isActive: z.boolean().optional(),
  imageUrl: z.string().optional(),
});

export const linkProductModifiersSchema = z.object({
  groupIds: z.array(z.string()),
});

export type CreateProductDto = z.infer<typeof createProductSchema>;
export type CreateRecipeDto = z.infer<typeof createRecipeSchema>;
export type UpdateProductDto = z.infer<typeof updateProductSchema>;
