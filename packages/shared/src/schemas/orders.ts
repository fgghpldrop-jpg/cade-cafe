import { z } from 'zod';

const orderItemSchema = z.object({
  productId: z.string().min(1),
  quantity: z.number().positive(),
  modifierIds: z.array(z.string()).optional(),
  comment: z.string().optional(),
});

export const createOrderSchema = z.object({
  outletId: z.string().min(1),
  shiftId: z.string().optional(),
  tableId: z.string().optional(),
  customerId: z.string().optional(),
  type: z.enum(['DINE_IN', 'TAKEAWAY', 'DELIVERY']).optional(),
  clientOrderId: z.string().optional(),
  version: z.number().int().optional(),
  comment: z.string().optional(),
  items: z.array(orderItemSchema).min(1),
});

export const addOrderItemsSchema = z.object({
  items: z.array(orderItemSchema).min(1),
});

export const payOrderSchema = z.object({
  payments: z
    .array(
      z.object({
        paymentTypeId: z.string().min(1),
        amount: z.number().positive(),
        externalId: z.string().optional(),
      }),
    )
    .min(1),
  discountCode: z.string().optional(),
  customerId: z.string().optional(),
  bonusToRedeem: z.number().int().min(0).optional(),
});

export const openShiftSchema = z.object({
  outletId: z.string().min(1),
  openingCash: z.number().min(0).optional(),
});

export const closeShiftSchema = z.object({
  closingCash: z.number().min(0),
});

export const fiscalReceiptSchema = z.object({
  orderId: z.string().min(1),
  paymentId: z.string().optional(),
});

export const oplatiPaymentSchema = z.object({
  orderId: z.string().min(1),
});

export const syncOrderSchema = z.object({
  clientOrderId: z.string().min(1),
  version: z.number().int(),
  deviceId: z.string().min(1),
  order: createOrderSchema,
});

export const transferTableSchema = z.object({
  tableId: z.string().min(1),
});

export type CreateOrderDto = z.infer<typeof createOrderSchema>;
export type AddOrderItemsDto = z.infer<typeof addOrderItemsSchema>;
export type PayOrderDto = z.infer<typeof payOrderSchema>;
export type SyncOrderDto = z.infer<typeof syncOrderSchema>;
export type CloseShiftDto = z.infer<typeof closeShiftSchema>;
export type FiscalReceiptDto = z.infer<typeof fiscalReceiptSchema>;
export type OplatiPaymentDto = z.infer<typeof oplatiPaymentSchema>;
export type TransferTableDto = z.infer<typeof transferTableSchema>;
