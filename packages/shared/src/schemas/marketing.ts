import { z } from 'zod';

export const createDiscountSchema = z.object({
  name: z.string().min(1),
  type: z.enum(['PERCENT', 'FIXED', 'HAPPY_HOUR']),
  value: z.number().positive(),
  promoCode: z.string().optional(),
  startAt: z.string().datetime().optional(),
  endAt: z.string().datetime().optional(),
  isActive: z.boolean().optional(),
});

export const updateDiscountSchema = createDiscountSchema.partial();

export const createLoyaltySchema = z.object({
  name: z.string().min(1),
  pointsPerUnit: z.number().min(0).optional(),
  redeemRate: z.number().min(0).optional(),
  isActive: z.boolean().optional(),
});

export const updateLoyaltySchema = createLoyaltySchema.partial();

export type CreateDiscountDto = z.infer<typeof createDiscountSchema>;
export type UpdateDiscountDto = z.infer<typeof updateDiscountSchema>;
