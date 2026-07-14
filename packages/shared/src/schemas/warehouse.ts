import { z } from 'zod';

export const createStockDocumentSchema = z
  .object({
    warehouseId: z.string(),
    targetWarehouseId: z.string().optional(),
    type: z.enum(['RECEIPT', 'WRITE_OFF', 'TRANSFER', 'INVENTORY']),
    comment: z.string().optional(),
    items: z.array(
      z.object({
        productId: z.string(),
        quantity: z.number(),
        unitCost: z.number().min(0).optional(),
      }),
    ),
  })
  .refine((d) => d.type !== 'TRANSFER' || !!d.targetWarehouseId, {
    message: 'targetWarehouseId is required for TRANSFER documents',
    path: ['targetWarehouseId'],
  });

export type CreateStockDocumentDto = z.infer<typeof createStockDocumentSchema>;
