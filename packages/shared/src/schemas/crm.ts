import { z } from 'zod';

export const upsertDiscountGroupSchema = z.object({
  name: z.string().min(1),
  discountPercent: z.number().min(0).max(100).optional(),
  bonusPercent: z.number().min(0).max(100).optional(),
  minTotalSpent: z.number().min(0).optional(),
  allowBonusPayment: z.boolean().optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().optional(),
});

export const upsertCustomerSchema = z.object({
  name: z.string().min(1),
  phone: z.string().min(3),
  email: z.string().email().optional().or(z.literal('')),
  cardNumber: z.string().optional(),
  birthday: z.coerce.date().optional(),
  discountGroupId: z.string().optional().nullable(),
  discountPercent: z.number().min(0).max(100).optional().nullable(),
  note: z.string().optional(),
  isActive: z.boolean().optional(),
});

// Ручная корректировка бонусного баланса (начисление/списание вручную).
export const adjustBonusSchema = z.object({
  amount: z.number().int(),
  comment: z.string().optional(),
});

export type UpsertDiscountGroupDto = z.infer<typeof upsertDiscountGroupSchema>;
export type UpsertCustomerDto = z.infer<typeof upsertCustomerSchema>;
export type AdjustBonusDto = z.infer<typeof adjustBonusSchema>;
