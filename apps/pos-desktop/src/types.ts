export interface Modifier {
  id: string;
  name: string;
  price: number | string;
  isActive?: boolean;
}

export interface ModifierGroup {
  id: string;
  name: string;
  minSelect: number;
  maxSelect: number;
  isRequired: boolean;
  modifiers: Modifier[];
}

export interface ModifierLink {
  group: ModifierGroup;
}

export interface Category {
  id: string;
  name: string;
  sortOrder?: number;
}

export interface Product {
  id: string;
  name: string;
  description?: string | null;
  unit?: string | null;
  barcode?: string | null;
  categoryId?: string | null;
  category?: Category | null;
  isActive?: boolean;
  prices: { price: number | string }[];
  modifierLinks?: ModifierLink[];
}

export interface FloorTable {
  id: string;
  name: string;
  seats: number;
  posX: number;
  posY: number;
  isActive: boolean;
  status: 'FREE' | 'OCCUPIED';
  currentOrder: {
    id: string;
    status: string;
    total: number | string;
    subtotal: number | string;
    createdAt: string;
    itemCount: number;
  } | null;
}

export interface FloorHall {
  id: string;
  name: string;
  sortOrder: number;
  tables: FloorTable[];
}

export interface FloorResponse {
  outlet: { id: string; name: string };
  halls: FloorHall[];
}

export interface Outlet {
  id: string;
  name: string;
}

export interface Order {
  id: string;
  tableId?: string | null;
  status: string;
  subtotal: number | string;
  discountAmount: number | string;
  total: number | string;
  items?: {
    id: string;
    productId: string;
    name: string;
    quantity: number | string;
    unitPrice: number | string;
    total: number | string;
    modifiers?: { modifierId: string; name: string; price: number | string }[];
  }[];
  payments?: {
    id: string;
    amount: number | string;
    fiscalReceipt?: string | null;
    paymentType?: { name: string; code: string };
  }[];
  outlet?: { name: string };
  table?: { name: string } | null;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  cardNumber?: string | null;
  bonusBalance: number;
  discountPercent?: number | string | null;
  discountGroup?: {
    name: string;
    discountPercent?: number | string | null;
    bonusPercent?: number | string | null;
    allowBonusPayment?: boolean;
  } | null;
}

export interface PromoDiscount {
  id: string;
  name?: string;
  promoCode?: string | null;
  type: string;
  value: number | string;
  isActive?: boolean;
}

export interface PaymentType {
  id: string;
  name: string;
  code: string;
  isCash: boolean;
}

export interface CartModifier {
  id: string;
  name: string;
  price: number;
}

export interface CartItem {
  key: string;
  productId: string;
  name: string;
  unitPrice: number;
  quantity: number;
  modifierIds: string[];
  modifiers: CartModifier[];
}

export interface SplitPayment {
  paymentTypeId: string;
  amount: string;
}

export interface ShiftReport {
  shift: {
    id: string;
    openingCash: number | string;
    closingCash?: number | string | null;
    totalSales: number | string;
    openedAt: string;
    outlet: { name: string };
    cashier: { firstName: string; lastName: string };
  };
  summary: {
    orderCount: number;
    itemCount: number;
    voidedCount: number;
    totalSales: number | string;
    openingCash: number | string;
    cashSales: number | string;
    expectedCash: number | string;
    closingCash: number | string | null;
    cashDifference: number | string | null;
  };
  paymentsByType: {
    name: string;
    code: string;
    isCash: boolean;
    amount: number | string;
  }[];
}

export type Tab = 'hall' | 'orders' | 'menu' | 'payment';

export interface Paginated<T> {
  data: T[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}
