import { z } from 'zod';

export const RESERVATION_STATUSES = [
  'NEW',
  'CONFIRMED',
  'SEATED',
  'COMPLETED',
  'CANCELLED',
  'NO_SHOW',
] as const;

export const createReservationSchema = z.object({
  outletId: z.string(),
  tableId: z.string().optional().nullable(),
  customerId: z.string().optional().nullable(),
  guestName: z.string().min(1),
  phone: z.string().min(3),
  guestsCount: z.number().int().min(1).optional(),
  reservedAt: z.coerce.date(),
  durationMin: z.number().int().min(15).optional(),
  comment: z.string().optional(),
});

export const updateReservationStatusSchema = z.object({
  status: z.enum(RESERVATION_STATUSES),
});

export type CreateReservationDto = z.infer<typeof createReservationSchema>;
export type UpdateReservationStatusDto = z.infer<typeof updateReservationStatusSchema>;
