# CADE — AI Porting Specification (полный контракт для переноса функций)

> **Назначение этого файла:** другая ИИ-модель **не имеет** исходников Cade.  
> По этому документу она должна **добавить / пересобрать все функции** в другом приложении один-в-один по поведению.  
>  
> **Правила для принимающей ИИ:**  
> 1. Реализуй **все функции из чеклиста §9** (Must have).  
> 2. Не выдумывай поля/эндпоинты вне документа.  
> 3. Где написано «как в исходнике Cade» — следуй формулам и переходам статусов дословно.  
> 4. UI-карту §8 используй как экранный чеклист; API-контракты §4–§6 — как источник истины для бэкенда.  
> 5. Обзорный файл `DOCUMENTATION.md` — вспомогательный; **этот файл приоритетнее**.

**Продукт:** Cade (Caffesta Analog) — multi-tenant SaaS автоматизации общепита/розницы (Беларусь, BYN, Europe/Minsk).

**Клиенты исходной системы (для ориентира, не обязательно копировать технологию):**
- Admin (web + Electron shell)
- POS Desktop (Electron)
- POS Mobile (Expo, offline sync)
- Public QR-меню (без auth)

**API base:** `/api/v1`  
**Auth:** `Authorization: Bearer <accessToken>`  
**Realtime:** Socket.IO namespace `/realtime`, room `outlet:{outletId}`  
**Permissions:** AND — нужны **все** ключи из списка требования.

---

## §1. Глобальные инварианты (обязательны)

1. **Tenant isolation:** все бизнес-данные фильтруются по `organizationId` из JWT.
2. **Пагинация:** `page` ≥1, `limit` 1..100; ответ `{ data, meta: { total, page, limit, totalPages } }`.
3. **Деньги/кол-ва:** в API number; в БД decimal(12,2) или (12,3).
4. **Цены товара:** сначала цена точки `(productId, outletId)`, иначе глобальная `(productId, outletId=null)`, иначе `0`.
5. **При создании Outlet** всегда создавать Warehouse с именем `Склад {outlet.name}`.
6. **Модули org** (`pos`,`warehouse`,`delivery`,`loyalty`,`analytics`,`fiscal`,`kitchen`) хранятся, но **не гасятся** доступом в runtime.
7. **Две системы лояльности:**  
   - Marketing `LoyaltyProgram`/`LoyaltyMember` — CRUD, **НЕ участвуют в pay**.  
   - CRM `Customer` + `DiscountGroup` — **именно они** работают при оплате.
8. **Доставка DELIVERED** ставит Order=`PAID` **без** stock/loyalty/finance/payments (упрощённый путь).
9. **Refresh token** одноразовый (rotation), срок 7 дней, access default 15m.
10. **Audit** писать минимум на: `order.pay`, `shift.close`, `stock.post`.

### Permission keys (полный каталог)

```
org:read, org:write
users:read, users:write
outlets:read, outlets:write
catalog:read, catalog:write
warehouse:read, warehouse:write
orders:read, orders:write
pos:use
reports:read
delivery:read, delivery:write
integrations:write
```

### System role slugs (константы)
`owner | admin | manager | cashier | courier | warehouse`

### Demo (для тестов поведения)
- org slug: `demo-cafe`
- login: `owner@demo.local` / `demo1234`
- payment codes: `cash`, `card`, `oplati`
- discount groups: Базовая 0%/3%@0, Серебро 5%/5%@300, Золото 10%/7%@1000

---

## §2. Enums (точные значения)

```
ProductType: DISH | PRODUCT | SEMI_FINISHED | INGREDIENT
StockDocumentType: RECEIPT | WRITE_OFF | TRANSFER | INVENTORY
StockDocumentStatus: DRAFT | POSTED | CANCELLED
ShiftStatus: OPEN | CLOSED
OrderStatus: DRAFT | PENDING | IN_PROGRESS | READY | PAID | CANCELLED | REFUNDED
KitchenItemStatus: PENDING | COOKING | READY | SERVED
OrderType: DINE_IN | TAKEAWAY | DELIVERY
DiscountType: PERCENT | FIXED | HAPPY_HOUR
ReservationStatus: NEW | CONFIRMED | SEATED | COMPLETED | CANCELLED | NO_SHOW
FinanceTxnKind: INCOME | EXPENSE
FinanceAccountType: CASH | BANK | OTHER
DeliveryStatus: DRAFT | PENDING | ACCEPTED | PREPARING | READY | PACKED | WITH_COURIER | DELIVERED | CANCELLED
IntegrationProvider: OPLATI | SMS_BY | FISCAL_NASTOYASHAYA | FISCAL_ALPHA | ONE_C
SubscriptionPlan: TRIAL | BASIC | PRO | ENTERPRISE
SubscriptionStatus: ACTIVE | TRIAL | EXPIRED | CANCELLED
```

### Переходы OrderStatus

| Действие | Результат |
|----------|-----------|
| POS create | `DRAFT` |
| Public menu order | `PENDING` |
| send-kitchen (если не PAID/CANCELLED) | `IN_PROGRESS`, items.kitchenStatus=`PENDING` |
| kitchen: all SERVED или all READY\|SERVED | order → `READY` |
| kitchen: COOKING/PENDING на item | order → `IN_PROGRESS` |
| pay (не PAID) | `PAID` + paidAt |
| cancel (не PAID) | `CANCELLED` |
| delivery → DELIVERED | order → `PAID` (bypass) |
| REFUNDED | нет API-сеттера |

Остальные статусы (Kitchen, Delivery, Reservation, Shift, Stock):  
**жёсткой state-machine нет** — API принимает enum (кроме Stock: только DRAFT→POSTED; Shift: OPEN→CLOSED).

---

## §3. Алгоритмы (воспроизвести дословно)

### §3.1 Цена позиции заказа
```
unitPrice = resolveProductPrice(outlet) + sum(selectedModifier.price)
item.total = unitPrice * quantity
order.subtotal = sum(item.total)
```

### §3.2 Оплата заказа `POST /orders/:id/pay` (критично)

Preconditions: order exists in org; если status=`PAID` → error `"Order already paid"`.

Body:
```json
{
  "payments": [{ "paymentTypeId": "string", "amount": number>0, "externalId?": "string" }],
  "discountCode?": "string",
  "customerId?": "string",
  "bonusToRedeem?": integer >= 0
}
```

Алгоритм:
```
1. discountAmount = 0
2. IF discountCode:
     find Discount where promoCode=code AND isActive=true (в org)
     IF found:
       IF type == PERCENT: discountAmount = subtotal * value / 100
       ELSE: discountAmount = value          # FIXED и HAPPY_HOUR = fixed
     # отсутствует/неактивен код → discount 0, без ошибки
     # startAt/endAt НЕ проверяются

3. customerId = body.customerId || order.customerId
   IF customerId:
     discountPercent = customer.discountPercent ?? group.discountPercent ?? 0
     IF discountPercent > 0:
       discountAmount += (subtotal - discountAmount) * discountPercent / 100

4. saleTotal = max(0, subtotal - discountAmount)

5. BEGIN TRANSACTION
   IF customer:
     (bonusSpent, bonusEarned) = settleOrderLoyalty(customer, saleTotal, bonusToRedeem)
   ELSE:
     bonusSpent=0; bonusEarned=0

6. amountDue = saleTotal - bonusSpent
7. IF sum(payments.amount) != amountDue EXACTLY:
     throw "Payment sum {x} does not match amount due {y}"

8. Update order: status=PAID, discountAmount, total=saleTotal,
   bonusSpent, bonusEarned, paidAt=now, customerId;
   create Payment rows

9. IF outlet.warehouse:
     FOR each orderItem: deductForOrder(warehouse, item)

10. IF order.shiftId: shift.totalSales += saleTotal

11. finance.recordOrderIncome(org, amountDue, orderId)
    # только amountDue (не бонусы); категория «Выручка», default cash account

12. COMMIT; emit realtime order:updated
```

### §3.3 settleOrderLoyalty
```
allowBonus = group?.allowBonusPayment ?? true
maxRedeem = floor(saleTotal)
bonusSpent = allowBonus
  ? max(0, min(bonusToRedeem, customer.bonusBalance, maxRedeem))
  : 0
paidValue = saleTotal - bonusSpent
bonusEarned = round(paidValue * bonusPercent / 100)   # Math.round
newBalance = bonusBalance - bonusSpent + bonusEarned
newTotalSpent = totalSpent + saleTotal
visitCount += 1

# auto upgrade group:
groups = active DiscountGroups ORDER BY minTotalSpent DESC
pick first where newTotalSpent >= minTotalSpent
if pick.id != current: set discountGroupId = pick.id
```

Manual bonus adjust: `balance = max(0, current + amount)`.

### §3.4 Списание склада при продаже `deductForOrder`
```
IF product has Recipe:
  FOR each recipeItem:
    qty = recipeItem.quantity * orderQty / recipe.yieldAmount
    balance[ingredient] -= qty     # без guard >=0 (можно уйти в минус)
ELSE:
  balance[product] -= orderQty     # тоже без guard
```

### §3.5 Проведение складского документа `postDocument`
Только из `DRAFT`, иначе `"Document already posted"`.

| type | эффект |
|------|--------|
| INVENTORY | quantity = item.quantity (абсолют) |
| RECEIPT | += qty (guard ≥0) |
| WRITE_OFF | -= qty (guard ≥0, иначе `"Insufficient stock for product {id}"`) |
| TRANSFER | source -= (guard); target += |

TRANSFER: `targetWarehouseId` обязателен, ≠ source, та же org.

### §3.6 Отчёты cost / ABC
```
qty = sum(item.quantity)            # только Order.status=PAID
revenue = sum(item.total)
cost = product.costPrice * qty
profit = revenue - cost
margin = revenue ? round(profit/revenue*100, 1) : 0

ABC: sort by revenue desc
cumulativeShare of total revenue:
  A if cumulativeShare <= 80
  B if cumulativeShare <= 95
  else C
```
Dashboard lowStock: count balances where `quantity <= 5`.

### §3.7 Offline sync `POST /orders/sync`
Body: `{ clientOrderId, version:int, deviceId, order: CreateOrder }`

```
find by (org, clientOrderId)
IF found.version >= dto.version → return { order, conflict:false } без изменений
IF found.status == PAID → Conflict "Cannot update paid order"
ELSE update draft items OR create; write SyncEvent(eventType='SYNC')
```
Create order тоже идемпотентен по `clientOrderId`.

### §3.8 Public menu order
- Upsert Customer by phone (если phone дан)
- Order type=`DINE_IN`, status=`PENDING`
- Emit `order:updated` + `kitchen:updated`
- Response `{ orderId, status }` — **без оплаты**

Menu GET: products type DISH|PRODUCT с резолвленной ценой; брендинг menuLogo/menuPrimaryColor/menuShowPrices.

### §3.9 Register side effects
Создать:
- Organization (slug = slugify(name)+`-`+3hex)
- Subscription TRIAL 14 дней
- All MODULE_KEYS enabled
- Role owner + all permissions
- PaymentTypes: Наличные/cash, Карта/card
- FinanceAccount «Касса» CASH isDefault
- FinanceCategories: Выручка(INCOME), Закупка товаров/Аренда/Зарплата(EXPENSE)
- User isOwner + bcrypt cost 12 + tokens

---

## §4. Полные DTO (валидация Zod — реализовать так же)

### Auth
```
register: { organizationName: string(2..100), email, password(8..100), firstName(1..50), lastName(1..50) }
login:    { email, password(min1), organizationSlug? }
refresh:  { refreshToken(min1) }
```

### Organization / Outlets / Users
```
updateOrganization: partial { name(2..100)?, legalName?, taxId?, currency?, timezone?, address?, phone?,
  email?, menuLogoUrl?, menuPrimaryColor?, menuShowPrices? }

createOutlet: { name(1..100), address?, phone? }
updateOutlet: partial
createHall:   { outletId, name(min1), sortOrder?:int }
createTable:  { hallId, name(min1), seats?:int>=1 default4, posX?, posY? }

createUser: { email, password?(min8), firstName, lastName, phone?, roleIds?:string[], isActive? }
updateUser: partial
```

### Catalog
```
createCategory: { name, parentId?, sortOrder?:int }
createProduct: {
  name, categoryId?, description?, sku?, barcode?,
  type?: DISH|PRODUCT|SEMI_FINISHED|INGREDIENT,
  unit?, costPrice?>=0, price?>=0, outletId?
}
updateProduct: partial + { isActive?, imageUrl? }
createRecipe: {
  productId, yieldAmount?>0 default1, yieldUnit? default"порц", instructions?,
  items: [{ ingredientId, quantity>0, unit? default"г" }]
}
createModifierGroup: {
  name, minSelect?>=0 default0, maxSelect?>=1 default1, isRequired?,
  modifiers?: [{ name, price?>=0 }]
}
linkProductModifiers: { groupIds: string[] }
price patch: { outletId?, price }
```

### Warehouse
```
createStockDocument: {
  warehouseId, targetWarehouseId?, type: RECEIPT|WRITE_OFF|TRANSFER|INVENTORY,
  comment?, items: [{ productId, quantity, unitCost?>=0 }]
}
# refine: TRANSFER ⇒ targetWarehouseId required
```

### Orders / Shifts
```
createOrder: {
  outletId, shiftId?, tableId?, customerId?,
  type?: DINE_IN|TAKEAWAY|DELIVERY,
  clientOrderId?, version?:int, comment?,
  items: [{ productId, quantity>0, modifierIds?:string[], comment? }]
}
payOrder: { payments:[{paymentTypeId, amount>0, externalId?}], discountCode?, customerId?, bonusToRedeem?>=0 }
openShift: { outletId, openingCash?>=0 }
closeShift: { closingCash? }
syncOrder: { clientOrderId, version:int, deviceId, order: createOrder }
```

### CRM
```
upsertDiscountGroup: {
  name, discountPercent?(0..100), bonusPercent?(0..100),
  minTotalSpent?>=0, allowBonusPayment?, isActive?, sortOrder?:int
}
upsertCustomer: {
  name, phone(min3), email?(email|"") , cardNumber?, birthday?,
  discountGroupId?|null, discountPercent?(0..100)|null, note?, isActive?
}
adjustBonus: { amount:int (can be negative), comment? }
```

### Marketing
```
createDiscount: {
  name, type: PERCENT|FIXED|HAPPY_HOUR, value>0,
  promoCode?, startAt?: ISO datetime, endAt?: ISO datetime, isActive?
}
updateDiscount: partial
createLoyalty: { name, pointsPerUnit?>=0, redeemRate?>=0, isActive? }
loyalty member: { phone, name? }
```

### Finance
```
upsertAccount: { name, type?: CASH|BANK|OTHER, isDefault?, isActive? }
upsertCategory: { name, kind: INCOME|EXPENSE }
createTransaction: { accountId, categoryId?|null, kind, amount>0, comment? }
```

### Delivery
```
createDelivery: {
  outletId, customerName(min1), customerPhone(min5), address(min5),
  comment?, externalId?,
  items: [{ productId, quantity>0, modifierIds? }]
}
updateDeliveryStatus: {
  status: PENDING|ACCEPTED|PREPARING|READY|PACKED|WITH_COURIER|DELIVERED|CANCELLED,
  courierId?, cancelReason?
}
```

### Reservations
```
createReservation: {
  outletId, tableId?|null, customerId?|null,
  guestName(min1), phone(min3), guestsCount?:int>=1 default2,
  reservedAt: date, durationMin?:int>=15 default120, comment?
}
updateReservationStatus: { status: NEW|CONFIRMED|SEATED|COMPLETED|CANCELLED|NO_SHOW }
```

### Kitchen / Public
```
updateKitchenItem: { status: PENDING|COOKING|READY|SERVED }
publicOrder: {
  outletId, tableId?, customerName?, customerPhone?, comment?,
  items: [{ productId, quantity>0, comment? }]
}
```

---

## §5. Полный каталог API (метод · путь · права · тело/query)

**Prefix:** `/api/v1`

### Auth — Public
| Method | Path | Body |
|--------|------|------|
| POST | `/auth/register` | register |
| POST | `/auth/login` | login |
| POST | `/auth/refresh` | refresh |

### Organizations
| Method | Path | Perm |
|--------|------|------|
| GET | `/organizations/me` | org:read |
| PATCH | `/organizations/me` | org:write |
| GET | `/organizations/roles` | users:read |
| GET | `/organizations/permissions` | users:read |
| GET | `/organizations/payment-types` | orders:read |

### Users
| Method | Path | Perm |
|--------|------|------|
| GET | `/users` | users:read |
| GET | `/users/:id` | users:read |
| POST | `/users` | users:write |
| PATCH | `/users/:id` | users:write |

### Outlets
| Method | Path | Perm |
|--------|------|------|
| GET | `/outlets` | outlets:read |
| GET | `/outlets/:id` | outlets:read |
| POST | `/outlets` | outlets:write |
| PATCH | `/outlets/:id` | outlets:write |
| POST | `/outlets/halls` | outlets:write |
| POST | `/outlets/tables` | outlets:write |

### Catalog
| Method | Path | Perm |
|--------|------|------|
| GET/POST | `/catalog/categories` | catalog:read / write |
| PATCH/DELETE | `/catalog/categories/:id` | write |
| GET | `/catalog/products?outletId?` | read |
| POST | `/catalog/products` | write |
| PATCH/DELETE | `/catalog/products/:id` | write (DELETE=soft isActive=false) |
| PATCH | `/catalog/products/:id/price` | write |
| POST | `/catalog/products/:id/modifiers` | write |
| POST | `/catalog/recipes` | write |
| GET/POST | `/catalog/modifier-groups` | read / write |

### Warehouse
| Method | Path | Perm | Notes |
|--------|------|------|-------|
| GET | `/warehouse` | read | active warehouses |
| GET | `/warehouse/balances?warehouseId?` | read | |
| GET | `/warehouse/movement?warehouseId&from&to` | read | POSTED only; INVENTORY ignored |
| GET | `/warehouse/documents?page&limit` | read | paginated |
| POST | `/warehouse/documents` | write | DRAFT |
| POST | `/warehouse/documents/:id/post` | write | audit stock.post |

### Orders
| Method | Path | Perm | Notes |
|--------|------|------|-------|
| GET | `/orders?outletId&status&page&limit` | orders:read | |
| GET | `/orders/:id` | orders:read | +payments+delivery+syncEvents |
| POST | `/orders` | orders:write **AND** pos:use | DRAFT |
| POST | `/orders/sync` | both | offline |
| POST | `/orders/:id/pay` | both | audit order.pay |
| POST | `/orders/:id/cancel` | orders:write | |
| POST | `/orders/:id/send-kitchen` | both | |

### Shifts
| Method | Path | Perm |
|--------|------|------|
| GET | `/shifts/current?outletId` | orders:read AND pos:use |
| GET | `/shifts?outletId` | orders:read |
| POST | `/shifts/open` | pos:use |
| POST | `/shifts/:id/close` | pos:use (audit) |

### Kitchen
| Method | Path | Perm |
|--------|------|------|
| GET | `/kitchen/tickets?outletId` | orders:read |
| PATCH | `/kitchen/items/:id/status` | orders:write |

### CRM
| Method | Path | Perm |
|--------|------|------|
| GET/POST | `/crm/discount-groups` | reports:read / org:write |
| PATCH | `/crm/discount-groups/:id` | org:write |
| GET | `/crm/customers?search` | reports:read |
| GET | `/crm/customers/lookup?q` | pos:use (exact phone OR cardNumber, active) |
| GET | `/crm/customers/:id` | reports:read |
| POST | `/crm/customers` | pos:use |
| PATCH | `/crm/customers/:id` | org:write |
| POST | `/crm/customers/:id/bonus` | org:write |

### Marketing
| Method | Path | Perm |
|--------|------|------|
| GET | `/marketing/discounts` | reports:read |
| POST/PATCH/DELETE | `/marketing/discounts[/:id]` | org:write (DELETE=soft) |
| GET/POST | `/marketing/loyalty` | reports:read / org:write |
| PATCH | `/marketing/loyalty/:id` | org:write |
| GET/POST | `/marketing/loyalty/:id/members` | reports:read / org:write |

### Finance
| Method | Path | Perm |
|--------|------|------|
| GET/POST | `/finance/accounts` | reports:read / org:write |
| PATCH | `/finance/accounts/:id` | org:write |
| GET/POST | `/finance/categories` | reports:read / org:write |
| GET/POST | `/finance/transactions` | reports:read / org:write |
| GET | `/finance/report?from&to` | reports:read |

### Delivery
| Method | Path | Auth |
|--------|------|------|
| GET | `/delivery?outletId&status` | delivery:read |
| POST | `/delivery` | delivery:write |
| PATCH | `/delivery/:id/status` | delivery:write |
| POST | `/delivery/api-keys` | integrations:write → returns raw `cade_...` once |
| POST | `/delivery/webhooks` | integrations:write |
| POST | `/delivery/external/orders` | Public + header `x-api-key` |

Webhooks events: `delivery.created`, `delivery.status_changed`  
Signature header: `X-Cade-Signature` = sha256(JSON+secret), event: `X-Cade-Event`.

### Reservations
| Method | Path | Perm |
|--------|------|------|
| GET | `/reservations?outletId&status&from&to` | orders:read |
| POST | `/reservations` | orders:write |
| PATCH | `/reservations/:id/status` | orders:write |

### Reports (all reports:read)
```
GET /reports/dashboard?outletId?
GET /reports/sales-by-day?days=30&outletId?
GET /reports/top-products
GET /reports/sales-by-outlet
GET /reports/realization?from&to&outletId
GET /reports/abc?from&to&outletId
GET /reports/totals?from&to&outletId
GET /reports/by-employees?from&to&outletId
GET /reports/by-customers?from&to
GET /reports/by-categories?from&to&outletId
GET /reports/export/realization  → CSV UTF-8 BOM, delimiter ;
GET /reports/export/abc
```

### Public (no auth)
```
GET  /public/menu/:slug?outletId?
POST /public/menu/:slug/order
```

### Integrations
```
GET  /integrations                         integrations:write
POST /integrations/:provider               { config, isActive? }
POST /integrations/fiscal/receipt          orders:write
POST /integrations/oplati/payment          orders:write { amount, orderId }
POST /integrations/sms/otp                 org:write { phone } → OTP TTL 300s, max 5 attempts
POST /integrations/sms/verify              JWT (no RequirePermissions) { phone, code }
GET  /integrations/1c/export?from&to&warehouseId?   reports:read
```

### Storage / Audit / Health
```
POST /storage/upload     catalog:write  multipart file max5MB jpeg/png/webp/gif → {key,url}
GET  /audit?action&userId&from&to&page&limit   org:read
GET  /health             Public
```

### Realtime events → client
```
order:updated | kitchen:updated | delivery:updated
Connect: JWT via auth.token or query.token + query.outletId required
```

---

## §6. Модель данных (минимальные поля сущностей)

Реализуй сущности с этими полями (типы упрощены):

**Organization:** id, name, slug unique, legalName?, taxId?, currency="BYN", timezone="Europe/Minsk", address?, phone?, email?, menuLogoUrl?, menuPrimaryColor="#2563eb", menuShowPrices=true, timestamps

**Subscription:** plan, status, trialEndsAt?, expiresAt?  
**OrganizationModule:** moduleKey, enabled  
**User:** orgId, email unique(org), passwordHash, firstName, lastName, phone?, isActive, isOwner  
**Role / Permission / UserRole / RefreshToken** — standard RBAC  
**Outlet:** name, address?, phone?, isActive, fiscalConfig?  
**Warehouse:** name, address?, outletId? unique, isActive  
**Hall:** outletId, name, sortOrder  
**Table:** hallId, name, seats=4, posX=0, posY=0, isActive  
**Category:** name, parentId?, sortOrder, isActive  
**Product:** categoryId?, name, description?, sku?, barcode?, type=DISH, unit="шт", costPrice=0, imageUrl?, isActive  
**ProductPrice:** productId, outletId?, price unique(productId,outletId)  
**ModifierGroup / Modifier / ProductModifierGroup**  
**Recipe / RecipeItem** (productId unique; yieldAmount=1, yieldUnit="порц")  
**StockDocument / StockDocumentItem / StockBalance**  
**Shift:** outletId, cashierId, status, openedAt, closedAt?, openingCash, closingCash?, totalSales  
**Order:** outlet/shift/cashier/table/customer?, clientOrderId unique(org), version, type, status, subtotal, discountAmount, total, bonusEarned, bonusSpent, comment?, paidAt?  
**OrderItem:** productId, name snapshot, qty, unitPrice, discount=0, total, comment?, kitchenStatus  
**OrderItemModifier:** modifierId, name, price snapshots  
**PaymentType:** name, code unique(org), isCash, isActive, config?  
**Payment:** paymentTypeId, amount, fiscalReceipt?, externalId?  
**SyncEvent:** orderId, deviceId, eventType, payload Json, version  
**Discount / LoyaltyProgram / LoyaltyMember**  
**DiscountGroup / Customer**  
**Reservation**  
**FinanceAccount / FinanceCategory / FinanceTransaction** (orderId? on txn)  
**DeliveryOrder** 1:1 orderId  
**ApiKey / Webhook / IntegrationConfig / AuditLog**

---

## §7. Целевые клиентские поверхности (что должно появиться в другом приложении)

Переноси **функциональность**, не обязательно визуальный дизайн Cade.  
Ниже — **Must-have feature surfaces**. Если у целевого приложения другие экраны — разложи эти функции по его IA, но **не пропускай**.

---

## §8. UI → API binding (исходный UX как эталон поведения)

### Admin navigation (17)
Dashboard, Outlets, Users, Catalog(4 tabs), Warehouse(3 tabs), Orders(read), Kitchen, Reservations, Delivery(status), Clients, Marketing, QR-menu, Finance, Reports(6 tabs), Boss, Audit, Integrations + Logout.

### A. Auth screens
**Login:** fields email*, password*, organizationSlug?; `POST /auth/login`; store tokens; go dashboard.  
**Register:** organizationName*, firstName*, lastName*, email*, password*(min8); `POST /auth/register`.

### B. Dashboard
Queries: `/reports/dashboard`, `/reports/sales-by-day`, `/organizations/me`.  
Show: todayOrders, todayRevenue, totalProducts, lowStockCount; 30-day revenue chart.

### C. Catalog tabs
1. **Products:** list active; create/edit modal fields name*, type(DISH/PRODUCT/SEMI_FINISHED/INGREDIENT), category?, price, unit∈{шт,г,кг,л,мл,порц}, barcode?, description?, image upload; DELETE soft.  
   API: GET/POST/PATCH/DELETE `/catalog/products`, upload `/storage/upload`.
2. **Categories:** create/edit/delete; parent select.  
3. **Recipes:** select DISH|SEMI_FINISHED; rows ingredient(INGREDIENT|SEMI_FINISHED)+qty+unit; `POST /catalog/recipes`.  
4. **Modifiers:** create group(min/max/required + options); link product↔groups via `{groupIds}`.

### D. Warehouse tabs
1. Balances table  
2. Documents list + **Провести** → POST `.../post`  
3. Create: type RECEIPT|WRITE_OFF|TRANSFER|INVENTORY + warehouse + target(if TRANSFER) + items → POST documents

### E. Outlets
List expand halls/tables; create/edit outlet; create hall; create table(seats,posX,posY). Auto warehouse on create (backend).

### F. Users
List; create {email,firstName,lastName,password}. *(API also PATCH/roles — желательно добавить в целевом app.)*

### G. Orders (admin)
Read-only list from `GET /orders`.

### H. Kitchen
Select outlet; poll tickets 5s; buttons COOKING/READY/SERVED on items.

### I. Reservations
Create {outletId, guestName, phone, guestsCount, reservedAt}; status select full enum.

### J. Delivery
List; status buttons PENDING→PREPARING→READY→WITH_COURIER→DELIVERED.  
*(Must also implement create delivery + api-keys if target app claims full parity — see §9.)*

### K. Clients
Search; create customer; list; create discount groups.  
*(Recommended: PATCH customer, adjust bonus, edit groups.)*

### L. Marketing
Discounts CRUD (types PERCENT/FIXED/HAPPY_HOUR, promo, dates, active).  
Loyalty programs create/edit (pointsPerUnit, redeemRate). Members API exists.

### M. QR-menu settings
PATCH org {menuLogoUrl, menuPrimaryColor, menuShowPrices}; pick outlet; show public URL `/menu/{slug}?outletId=` + QR.

### N. Public menu (guest)
GET menu; cart ±; checkout name/phone/comment; POST public order; success state.

### O. Finance
Show accounts + report KPI; create transaction {accountId, kind, categoryId?, amount, comment}.  
*(Recommended: create accounts/categories.)*

### P. Reports tabs
Totals (KPI + byPaymentType), Realization(+CSV), ABC(+CSV), Employees, Customers, Categories.  
*(Recommended: date filters, sales-by-outlet.)*

### Q. Boss
Fullscreen KPI: dashboard(poll 30s), sales-by-day?days=7, totals, top-products.

### R. Audit
`GET /audit?action&page&limit=50`; table; pagination.

### S. Integrations
Providers OPLATI, SMS_BY, FISCAL_NASTOYASHAYA, ONE_C; save config+isActive.  
*(Recommended invoke endpoints: fiscal/oplati/sms/1c.)*

### T. POS Desktop behavior (full cashier)
Login → select outlet → open/close shift →  
**Hall:** halls/tables, occupied order total →  
**Menu:** categories, products, modifier modal validation → cart qty± → create order DINE_IN → send-kitchen →  
**Pay:** customer lookup, promo, bonus redeem, split payments exact match → pay → (optional fiscal/print mock).

### U. POS Mobile behavior
Login → products grid → cart → pay cash (or first payment type) →  
offline: cache products; on fail enqueue; Sync → `POST /orders/sync` with clientOrderId/version/deviceId.  
Socket order:updated reload. Open shift only. No tables/modifiers/split/promo.

---

## §9. Чеклист переноса для ИИ (отмечай Done)

### Must-have (полная функциональная паритетность бэкенда)
- [ ] Multi-tenant auth register/login/refresh + RBAC permissions
- [ ] Org me + update branding fields
- [ ] Users CRUD + role assignment
- [ ] Outlets + halls + tables (+ auto warehouse)
- [ ] Catalog categories/products/prices/recipes/modifiers/upload
- [ ] Warehouse balances/documents/post (+ movement report)
- [ ] Shifts open/close/current
- [ ] Orders create/list/get/pay/cancel/send-kitchen/sync
- [ ] Pay pipeline §3.2 + loyalty §3.3 + stock §3.4 + finance income
- [ ] Kitchen tickets + item status auto order status
- [ ] CRM customers + discount groups + bonus adjust + lookup
- [ ] Marketing discounts + loyalty programs/members
- [ ] Reservations create + status
- [ ] Delivery create + status + api-keys + webhooks + external orders
- [ ] Finance accounts/categories/transactions/report
- [ ] Reports all endpoints + CSV exports + formulas §3.6
- [ ] Public menu GET + order
- [ ] Integrations config + fiscal/oplati/sms/1c endpoints
- [ ] Audit log read + write on pay/close/post
- [ ] Realtime order/kitchen/delivery events
- [ ] Health endpoint
- [ ] Rate limiting + JWT guards

### Must-have UI surfaces (если целевое приложение — backoffice/POS)
- [ ] Admin-equivalent surfaces §8 A–S (все вкладки и кнопки)
- [ ] POS full flow §8 T (или эквивалент с теми же API calls)
- [ ] Mobile offline pay/sync §8 U (если mobile есть)
- [ ] Public QR ordering

### Explicit non-goals / known quirks (сохранить поведение)
- [ ] Marketing LoyaltyProgram **не** влияет на pay
- [ ] HAPPY_HOUR и date windows скидок **не** enforced at pay
- [ ] Delivery DELIVERED → PAID без полного pay
- [ ] Stock sell can go negative; document WRITE_OFF cannot
- [ ] INVENTORY ignored in movement report
- [ ] Modules/subscription not gated at runtime
- [ ] OrderItem.discount field exists but pay uses order-level discount only

---

## §10. Acceptance tests (минимум)

1. Register → login → create outlet → see warehouse auto-created.  
2. Create category + DISH product + price + recipe with INGREDIENT → POST receipt stock → pay order → ingredient balance decreases by recipe qty.  
3. Create customer in Silver group with 50 bonus → pay with promo PERCENT + bonusRedeem → totals/finance/shift match formulas.  
4. Split payments must fail if sum ≠ amountDue; succeed if exact.  
5. Offline sync: create with clientOrderId offline → sync → second sync older version no overwrite; paid cannot sync-update.  
6. Public order → kitchen ticket visible → statuses to SERVED → order READY.  
7. Delivery create → DELIVERED → order PAID without payment rows.  
8. ABC classes boundaries 80/95; CSV downloads.  
9. Permission AND: cashier without pos:use cannot create order.  
10. Refresh rotates token; old refresh invalid.

---

## §11. Как пользоваться этим файлом (для принимающей ИИ)

```
Шаг 1: Создай/подключи data model (§6) + enums (§2)
Шаг 2: Реализуй API (§4 DTO + §5 endpoints + §3 algorithms)
Шаг 3: Подключи auth/RBAC/realtime/audit (§1)
Шаг 4: Добавь UI surfaces (§8) в целевое приложение
Шаг 5: Пройди чеклист §9 и acceptance §10
Шаг 6: Не добавляй «улучшений», ломающих формулы pay/loyalty/stock, без явного запроса
```

Если в целевом приложении уже есть частичные модули — мапь 1:1 по именам полей и контрактам pay/sync; не дублируй параллельные лояльности.

---

*Конец AI-SPEC. Источник истины для переноса функций Cade без доступа к репозиторию.*
