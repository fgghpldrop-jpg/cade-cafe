export const SYSTEM_ROLES = ['owner', 'admin', 'manager', 'cashier', 'courier', 'warehouse'] as const;

export const MODULE_KEYS = [
  'pos',
  'warehouse',
  'delivery',
  'loyalty',
  'analytics',
  'fiscal',
  'kitchen',
] as const;

export const DELIVERY_STATUSES = [
  'DRAFT',
  'PENDING',
  'ACCEPTED',
  'PREPARING',
  'READY',
  'PACKED',
  'WITH_COURIER',
  'DELIVERED',
  'CANCELLED',
] as const;

export const ORDER_STATUSES = [
  'DRAFT',
  'PENDING',
  'IN_PROGRESS',
  'READY',
  'PAID',
  'CANCELLED',
  'REFUNDED',
] as const;
