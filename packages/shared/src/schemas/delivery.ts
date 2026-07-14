import { z } from 'zod';

export const createDeliveryOrderSchema = z.object({
  outletId: z.string(),
  customerName: z.string().min(1),
  customerPhone: z.string().min(5),
  address: z.string().min(5),
  comment: z.string().optional(),
  externalId: z.string().optional(),
  items: z.array(
    z.object({
      productId: z.string(),
      quantity: z.number().positive(),
      modifierIds: z.array(z.string()).optional(),
    }),
  ),
});

export const updateDeliveryStatusSchema = z.object({
  status: z.enum([
    'PENDING',
    'ACCEPTED',
    'PREPARING',
    'READY',
    'PACKED',
    'WITH_COURIER',
    'DELIVERED',
    'CANCELLED',
  ]),
  courierId: z.string().optional(),
  cancelReason: z.string().optional(),
});

export type CreateDeliveryOrderDto = z.infer<typeof createDeliveryOrderSchema>;
export type UpdateDeliveryStatusDto = z.infer<typeof updateDeliveryStatusSchema>;
