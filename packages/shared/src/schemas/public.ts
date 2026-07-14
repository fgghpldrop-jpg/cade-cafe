import { z } from 'zod';

export const publicOrderSchema = z.object({
  outletId: z.string(),
  tableId: z.string().optional(),
  customerName: z.string().optional(),
  customerPhone: z.string().optional(),
  comment: z.string().optional(),
  items: z.array(
    z.object({
      productId: z.string(),
      quantity: z.number().positive(),
      comment: z.string().optional(),
    }),
  ),
});

export type PublicOrderDto = z.infer<typeof publicOrderSchema>;
