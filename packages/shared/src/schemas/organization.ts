import { z } from 'zod';

export const updateOrganizationSchema = z.object({
  name: z.string().min(2).max(100).optional(),
  legalName: z.string().optional(),
  taxId: z.string().optional(),
  currency: z.string().optional(),
  timezone: z.string().optional(),
  address: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().email().optional(),
  menuLogoUrl: z.string().optional(),
  menuPrimaryColor: z.string().optional(),
  menuShowPrices: z.boolean().optional(),
});

export const createOutletSchema = z.object({
  name: z.string().min(1).max(100),
  address: z.string().optional(),
  phone: z.string().optional(),
});

export const updateOutletSchema = createOutletSchema.partial();

export const createUserSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8).optional(),
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  phone: z.string().optional(),
  roleIds: z.array(z.string()).optional(),
  isActive: z.boolean().optional(),
});

export const updateUserSchema = createUserSchema.partial();

export const createHallSchema = z.object({
  outletId: z.string(),
  name: z.string().min(1),
  sortOrder: z.number().int().optional(),
});

export const createTableSchema = z.object({
  hallId: z.string(),
  name: z.string().min(1),
  seats: z.number().int().min(1).optional(),
  posX: z.number().optional(),
  posY: z.number().optional(),
});

export type UpdateOrganizationDto = z.infer<typeof updateOrganizationSchema>;
export type CreateOutletDto = z.infer<typeof createOutletSchema>;
export type UpdateOutletDto = z.infer<typeof updateOutletSchema>;
export type CreateUserDto = z.infer<typeof createUserSchema>;
export type UpdateUserDto = z.infer<typeof updateUserSchema>;
