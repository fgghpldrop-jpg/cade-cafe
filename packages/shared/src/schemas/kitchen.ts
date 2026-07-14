import { z } from 'zod';

export const KITCHEN_STATUSES = ['PENDING', 'COOKING', 'READY', 'SERVED'] as const;

export const updateKitchenItemSchema = z.object({
  status: z.enum(KITCHEN_STATUSES),
});

export type UpdateKitchenItemDto = z.infer<typeof updateKitchenItemSchema>;
