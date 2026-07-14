import { z } from 'zod';

export const upsertFinanceAccountSchema = z.object({
  name: z.string().min(1),
  type: z.enum(['CASH', 'BANK', 'OTHER']).optional(),
  isDefault: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

export const upsertFinanceCategorySchema = z.object({
  name: z.string().min(1),
  kind: z.enum(['INCOME', 'EXPENSE']),
});

export const createFinanceTransactionSchema = z.object({
  accountId: z.string(),
  categoryId: z.string().optional().nullable(),
  kind: z.enum(['INCOME', 'EXPENSE']),
  amount: z.number().positive(),
  comment: z.string().optional(),
});

export type UpsertFinanceAccountDto = z.infer<typeof upsertFinanceAccountSchema>;
export type UpsertFinanceCategoryDto = z.infer<typeof upsertFinanceCategorySchema>;
export type CreateFinanceTransactionDto = z.infer<typeof createFinanceTransactionSchema>;
