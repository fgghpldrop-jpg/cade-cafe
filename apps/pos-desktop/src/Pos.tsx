import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, clearTokens } from './api';
import { hardwareManager } from './hardware';
import {
  cartItemKey,
  cartItemTotal,
  computePayPreview,
  fmt,
  num,
  parseApiError,
  productPrice,
  productSearchBlob,
  sortProductsForCashier,
} from './helpers';
import { FloorPlan } from './components/FloorPlan';
import { OrdersBoard } from './components/OrdersBoard';
import { MenuGrid } from './components/MenuGrid';
import { CartSidebar } from './components/CartSidebar';
import { ModifiersModal } from './components/ModifiersModal';
import { ProductInfoModal } from './components/ProductInfoModal';
import { PaymentPanel } from './components/PaymentPanel';
import { ReceiptPreview } from './components/ReceiptPreview';
import { ShiftCloseModal } from './components/ShiftCloseModal';
import type {
  CartItem,
  CartModifier,
  Category,
  Customer,
  FloorHall,
  FloorResponse,
  FloorTable,
  Order,
  Outlet,
  PaymentType,
  Product,
  PromoDiscount,
  ShiftReport,
  SplitPayment,
  Tab,
} from './types';

interface Props {
  onLogout: () => void;
}

export function Pos({ onLogout }: Props) {
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [tab, setTab] = useState<Tab>('hall');
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [outletId, setOutletId] = useState<string | null>(null);
  const [shiftId, setShiftId] = useState<string | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [floorHalls, setFloorHalls] = useState<FloorHall[]>([]);
  const [paymentTypes, setPaymentTypes] = useState<PaymentType[]>([]);
  const [discounts, setDiscounts] = useState<PromoDiscount[]>([]);
  const [openingCash, setOpeningCash] = useState('0');
  const [floorLoading, setFloorLoading] = useState(false);
  const [menuLoading, setMenuLoading] = useState(false);

  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [selectedHallId, setSelectedHallId] = useState<string | null>(null);
  const [currentOrder, setCurrentOrder] = useState<Order | null>(null);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [categoryId, setCategoryId] = useState('all');
  const [productSearch, setProductSearch] = useState('');
  const [modifierProduct, setModifierProduct] = useState<Product | null>(null);
  const [infoProduct, setInfoProduct] = useState<Product | null>(null);
  const [modifierSelections, setModifierSelections] = useState<Record<string, string[]>>({});

  const [customerQuery, setCustomerQuery] = useState('');
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [discountCode, setDiscountCode] = useState('');
  const [bonusToRedeem, setBonusToRedeem] = useState('');
  const [splitPayments, setSplitPayments] = useState<SplitPayment[]>([]);

  const [receipt, setReceipt] = useState<Order | null>(null);
  const [hardwareWarning, setHardwareWarning] = useState<string | null>(null);
  const [shiftReport, setShiftReport] = useState<ShiftReport | null>(null);
  const [closingCash, setClosingCash] = useState('');

  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const categories = useMemo(() => {
    const map = new Map<string, Category>();
    products.forEach((p) => {
      if (p.category) map.set(p.category.id, p.category);
    });
    const sorted = Array.from(map.values()).sort(
      (a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999) || a.name.localeCompare(b.name, 'ru'),
    );
    return [{ id: 'all', name: 'Все' }, ...sorted];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const active = products.filter((p) => p.isActive !== false);
    const q = productSearch.trim().toLowerCase();
    // Search always across the whole menu so cashier does not miss items
    const pool = q
      ? active
      : categoryId === 'all'
        ? active
        : active.filter((p) => p.categoryId === categoryId || p.category?.id === categoryId);
    const matched = q
      ? pool.filter((p) => {
          const blob = productSearchBlob(p);
          return q.split(/\s+/).every((token) => blob.includes(token));
        })
      : pool;
    return [...matched].sort(sortProductsForCashier);
  }, [products, categoryId, productSearch]);

  const selectedTableName = useMemo(() => {
    for (const hall of floorHalls) {
      const t = hall.tables.find((x) => x.id === selectedTableId);
      if (t) return t.name;
    }
    return null;
  }, [floorHalls, selectedTableId]);

  const cartTotal = useMemo(() => cart.reduce((sum, item) => sum + cartItemTotal(item), 0), [cart]);

  const paidSoFar = useMemo(
    () => splitPayments.reduce((s, p) => s + (parseFloat(p.amount) || 0), 0),
    [splitPayments],
  );

  const payPreview = useMemo(() => {
    const subtotal = currentOrder ? num(currentOrder.subtotal) : cartTotal;
    return computePayPreview({
      subtotal,
      discountCode,
      discounts,
      customer,
      bonusToRedeem: bonusToRedeem ? parseInt(bonusToRedeem, 10) : 0,
    });
  }, [currentOrder, cartTotal, discountCode, discounts, customer, bonusToRedeem]);

  const amountDue = payPreview.amountDue;
  const remaining = Math.max(0, Math.round((amountDue - paidSoFar) * 100) / 100);

  const showToast = useCallback((msg: string, isError = false) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    if (isError) {
      setError(msg);
      setMessage('');
    } else {
      setMessage(msg);
      setError('');
    }
    toastTimer.current = setTimeout(() => {
      setMessage('');
      setError('');
    }, 4000);
  }, []);

  useEffect(() => () => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
  }, []);

  const loadShift = useCallback(async (oid: string) => {
    const shift = await api<{ id: string } | null>(`/shifts/current?outletId=${oid}`);
    setShiftId(shift?.id ?? null);
  }, []);

  const loadFloor = useCallback(async (oid: string) => {
    setFloorLoading(true);
    try {
      const floor = await api<FloorResponse>(`/outlets/${oid}/floor`);
      setFloorHalls(floor.halls);
      if (!selectedHallId && floor.halls[0]) setSelectedHallId(floor.halls[0].id);
    } finally {
      setFloorLoading(false);
    }
  }, [selectedHallId]);

  const loadProducts = useCallback(async (oid: string) => {
    setMenuLoading(true);
    try {
      const prods = await api<Product[]>(`/catalog/products?outletId=${oid}`);
      setProducts(prods);
    } finally {
      setMenuLoading(false);
    }
  }, []);

  const refresh = useCallback(
    async (oid?: string) => {
      const id = oid ?? outletId;
      if (!id) return;
      await Promise.all([loadShift(id), loadFloor(id), loadProducts(id)]);
    },
    [outletId, loadShift, loadFloor, loadProducts],
  );

  useEffect(() => {
    (async () => {
      try {
        const list = await api<Outlet[]>('/outlets');
        setOutlets(list.map((o) => ({ id: o.id, name: o.name })));
        const oid = list[0]?.id ?? null;
        if (!oid) return;
        setOutletId(oid);
        const pts = await api<PaymentType[]>('/organizations/payment-types');
        setPaymentTypes(pts);
        setSplitPayments([{ paymentTypeId: pts[0]?.id ?? '', amount: '' }]);
        try {
          const promo = await api<PromoDiscount[]>('/marketing/discounts');
          setDiscounts(promo);
        } catch {
          setDiscounts([]);
        }
        try {
          await hardwareManager.printer.connect();
        } catch {
          /* mock/soft */
        }
        await refresh(oid);
      } catch (e) {
        showToast(parseApiError(e), true);
      }
    })();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (outletId) refresh(outletId).catch((e) => showToast(parseApiError(e), true));
  }, [outletId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (floorHalls.length && !selectedHallId) setSelectedHallId(floorHalls[0].id);
  }, [floorHalls, selectedHallId]);

  async function selectTable(table: FloorTable) {
    setSelectedTableId(table.id);
    if (table.currentOrder) {
      try {
        const order = await api<Order>(`/orders/${table.currentOrder.id}`);
        setCurrentOrder(order);
        setCart([]);
        setTab('menu');
      } catch (e) {
        showToast(parseApiError(e), true);
      }
    } else {
      setCurrentOrder(null);
      setTab('menu');
    }
  }

  function openModifierModal(product: Product) {
    const initial: Record<string, string[]> = {};
    product.modifierLinks?.forEach((link) => {
      initial[link.group.id] = [];
    });
    setModifierSelections(initial);
    setModifierProduct(product);
  }

  function toggleModifier(groupId: string, modifierId: string, maxSelect: number) {
    setModifierSelections((prev) => {
      const current = prev[groupId] ?? [];
      if (current.includes(modifierId)) {
        return { ...prev, [groupId]: current.filter((id) => id !== modifierId) };
      }
      if (maxSelect === 1) return { ...prev, [groupId]: [modifierId] };
      if (current.length >= maxSelect) return prev;
      return { ...prev, [groupId]: [...current, modifierId] };
    });
  }

  function validateModifiers(product: Product): boolean {
    for (const link of product.modifierLinks ?? []) {
      const g = link.group;
      const selected = modifierSelections[g.id] ?? [];
      if (g.isRequired && selected.length < Math.max(1, g.minSelect)) {
        showToast(`Выберите модификаторы: ${g.name}`, true);
        return false;
      }
      if (selected.length < g.minSelect) {
        showToast(`Минимум ${g.minSelect} в группе «${g.name}»`, true);
        return false;
      }
    }
    return true;
  }

  function addToCart(product: Product, modifierIds: string[] = [], modifiers: CartModifier[] = []) {
    const key = cartItemKey(product.id, modifierIds);
    const price = productPrice(product);
    setCart((prev) => {
      const existing = prev.find((i) => i.key === key);
      if (existing) {
        return prev.map((i) => (i.key === key ? { ...i, quantity: i.quantity + 1 } : i));
      }
      return [
        ...prev,
        {
          key,
          productId: product.id,
          name: product.name,
          unitPrice: price,
          quantity: 1,
          modifierIds,
          modifiers,
        },
      ];
    });
  }

  function confirmModifiers() {
    if (!modifierProduct) return;
    if (!validateModifiers(modifierProduct)) return;
    const modifierIds: string[] = [];
    const modifiers: CartModifier[] = [];
    modifierProduct.modifierLinks?.forEach((link) => {
      const selected = modifierSelections[link.group.id] ?? [];
      link.group.modifiers.forEach((m) => {
        if (selected.includes(m.id)) {
          modifierIds.push(m.id);
          modifiers.push({ id: m.id, name: m.name, price: num(m.price) });
        }
      });
    });
    addToCart(modifierProduct, modifierIds, modifiers);
    setModifierProduct(null);
  }

  function handleProductClick(product: Product) {
    if (product.modifierLinks && product.modifierLinks.length > 0) openModifierModal(product);
    else addToCart(product);
  }

  function changeQty(key: string, delta: number) {
    setCart((prev) =>
      prev
        .map((i) => (i.key === key ? { ...i, quantity: i.quantity + delta } : i))
        .filter((i) => i.quantity > 0),
    );
  }

  function cartPayload() {
    return cart.map((i) => ({
      productId: i.productId,
      quantity: i.quantity,
      modifierIds: i.modifierIds.length ? i.modifierIds : undefined,
    }));
  }

  async function openShift() {
    if (!outletId) return;
    setBusy(true);
    try {
      const shift = await api<{ id: string }>('/shifts/open', {
        method: 'POST',
        body: JSON.stringify({ outletId, openingCash: parseFloat(openingCash) || 0 }),
      });
      setShiftId(shift.id);
      showToast('Смена открыта');
    } catch (e) {
      showToast(parseApiError(e), true);
    } finally {
      setBusy(false);
    }
  }

  async function beginCloseShift() {
    if (!shiftId) return;
    setBusy(true);
    try {
      const report = await api<ShiftReport>(`/shifts/${shiftId}/report`);
      setShiftReport(report);
      setClosingCash(fmt(num(report.summary.expectedCash)));
    } catch (e) {
      showToast(parseApiError(e), true);
    } finally {
      setBusy(false);
    }
  }

  async function confirmCloseShift() {
    if (!shiftId) return;
    setBusy(true);
    try {
      await api(`/shifts/${shiftId}/close`, {
        method: 'POST',
        body: JSON.stringify({ closingCash: parseFloat(closingCash) || 0 }),
      });
      setShiftId(null);
      setShiftReport(null);
      showToast('Смена закрыта');
    } catch (e) {
      showToast(parseApiError(e), true);
    } finally {
      setBusy(false);
    }
  }

  async function createOrder() {
    if (!outletId || cart.length === 0) {
      showToast('Добавьте позиции в корзину', true);
      return;
    }
    if (!shiftId) {
      showToast('Сначала откройте смену', true);
      return;
    }
    setBusy(true);
    try {
      const order = await api<Order>('/orders', {
        method: 'POST',
        body: JSON.stringify({
          outletId,
          tableId: selectedTableId ?? undefined,
          shiftId: shiftId ?? undefined,
          type: 'DINE_IN',
          items: cartPayload(),
        }),
      });
      setCurrentOrder(order);
      setCart([]);
      await loadFloor(outletId);
      showToast(`Заказ #${order.id.slice(-6)} создан`);
    } catch (e) {
      showToast(parseApiError(e), true);
    } finally {
      setBusy(false);
    }
  }

  async function addItemsToOrder() {
    if (!currentOrder || cart.length === 0) return;
    setBusy(true);
    try {
      const order = await api<Order>(`/orders/${currentOrder.id}/items`, {
        method: 'POST',
        body: JSON.stringify({ items: cartPayload() }),
      });
      setCurrentOrder(order);
      setCart([]);
      if (outletId) await loadFloor(outletId);
      showToast('Позиции добавлены');
    } catch (e) {
      showToast(parseApiError(e), true);
    } finally {
      setBusy(false);
    }
  }

  async function sendToKitchen() {
    if (!currentOrder) {
      showToast('Сначала создайте заказ', true);
      return;
    }
    setBusy(true);
    try {
      const order = await api<Order>(`/orders/${currentOrder.id}/send-kitchen`, { method: 'POST' });
      setCurrentOrder(order);
      if (outletId) await loadFloor(outletId);
      showToast('Отправлено на кухню');
    } catch (e) {
      showToast(parseApiError(e), true);
    } finally {
      setBusy(false);
    }
  }

  async function lookupCustomer() {
    if (!customerQuery.trim()) return;
    setBusy(true);
    try {
      const found = await api<Customer | null>(
        `/crm/customers/lookup?q=${encodeURIComponent(customerQuery.trim())}`,
      );
      if (found) {
        setCustomer(found);
        showToast(`Клиент: ${found.name}`);
      } else {
        setCustomer(null);
        showToast('Клиент не найден', true);
      }
    } catch (e) {
      showToast(parseApiError(e), true);
    } finally {
      setBusy(false);
    }
  }

  async function payOrder() {
    if (!currentOrder) {
      showToast('Нет активного заказа для оплаты', true);
      return;
    }
    if (!shiftId) {
      showToast('Сначала откройте смену', true);
      return;
    }
    const payments = splitPayments
      .map((p) => ({ paymentTypeId: p.paymentTypeId, amount: parseFloat(p.amount) || 0 }))
      .filter((p) => p.amount > 0);

    if (payments.length === 0) {
      showToast('Укажите суммы оплаты', true);
      return;
    }
    if (Math.abs(payments.reduce((s, p) => s + p.amount, 0) - amountDue) > 0.01) {
      showToast(`Сумма оплаты не совпадает с к оплате (${fmt(amountDue)})`, true);
      return;
    }

    setBusy(true);
    try {
      await api(`/orders/${currentOrder.id}/pay`, {
        method: 'POST',
        body: JSON.stringify({
          payments,
          discountCode: discountCode.trim() || undefined,
          customerId: customer?.id,
          bonusToRedeem: bonusToRedeem ? parseInt(bonusToRedeem, 10) : undefined,
        }),
      });

      let hwWarn: string | null = null;
      try {
        await api('/integrations/fiscal/receipt', {
          method: 'POST',
          body: JSON.stringify({ orderId: currentOrder.id }),
        });
      } catch (e) {
        hwWarn = `Фискализация: ${parseApiError(e)}`;
      }

      const paidOrder = await api<Order>(`/orders/${currentOrder.id}/receipt`);
      try {
        await hardwareManager.printer.connect();
        await hardwareManager.printer.printReceipt([
          'Cade POS',
          `Чек #${paidOrder.id.slice(-6)}`,
          `Итого: ${fmt(num(paidOrder.total))} BYN`,
        ]);
      } catch (e) {
        // Soft: mock printer / no device — don't scare cashier after successful pay
        console.warn('[POS] printer', e);
      }

      setHardwareWarning(hwWarn);
      setReceipt(paidOrder);
      showToast(`Оплачено: ${fmt(num(paidOrder.total))} BYN`);
      setCurrentOrder(null);
      setCart([]);
      setCustomer(null);
      setCustomerQuery('');
      setDiscountCode('');
      setBonusToRedeem('');
      setSplitPayments([{ paymentTypeId: paymentTypes[0]?.id ?? '', amount: '' }]);
      if (outletId) await loadFloor(outletId);
      setTab('hall');
    } catch (e) {
      showToast(parseApiError(e), true);
    } finally {
      setBusy(false);
    }
  }

  function newOrder() {
    setCurrentOrder(null);
    setCart([]);
    setCustomer(null);
    setDiscountCode('');
    setBonusToRedeem('');
  }

  function handleOutletChange(id: string) {
    setOutletId(id);
    setSelectedTableId(null);
    setSelectedHallId(null);
    newOrder();
  }

  async function reprintReceipt() {
    if (!receipt) return;
    try {
      await hardwareManager.printer.printReceipt([
        'Cade POS',
        `Чек #${receipt.id.slice(-6)}`,
        `Итого: ${fmt(num(receipt.total))} BYN`,
      ]);
      showToast('Отправлено на принтер');
    } catch (e) {
      showToast(parseApiError(e), true);
    }
  }

  return (
    <div className="pos">
      <header className="pos-top">
        <div className="pos-brand-block">
          <span className="pos-brand">Cade</span>
          <select
            className="outlet-pill"
            value={outletId ?? ''}
            onChange={(e) => handleOutletChange(e.target.value)}
          >
            {outlets.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
          <span className={`shift-pill ${shiftId ? 'on' : 'off'}`}>
            {shiftId ? 'Смена открыта' : 'Смена закрыта'}
          </span>
        </div>

        <nav className="pos-modes">
          {(
            [
              ['hall', 'Зал'],
              ['orders', 'Заказы'],
              ['menu', 'Меню'],
              ['payment', 'Оплата'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              className={`mode-tab ${tab === id ? 'active' : ''}`}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </nav>

        <div className="pos-top-actions">
          {shiftId ? (
            <button type="button" className="btn-soft touch" disabled={busy} onClick={beginCloseShift}>
              Закрыть смену
            </button>
          ) : (
            <div className="shift-open-row">
              <input
                type="number"
                className="opening-cash-input"
                min={0}
                step="0.01"
                title="Наличка в кассе"
                placeholder="0.00"
                value={openingCash}
                onChange={(e) => setOpeningCash(e.target.value)}
              />
              <button type="button" className="btn-accent touch" disabled={busy} onClick={openShift}>
                Открыть смену
              </button>
            </div>
          )}
          <button
            type="button"
            className="btn-ghost-dark touch"
            onClick={() => {
              clearTokens();
              onLogout();
            }}
          >
            Выход
          </button>
        </div>
      </header>

      {(message || error) && (
        <div className={`toast ${error ? 'toast-error' : ''}`}>{error || message}</div>
      )}

      <div className="pos-shell">
        <div className="pos-stage">
          {tab === 'hall' && (
            <FloorPlan
              halls={floorHalls}
              selectedHallId={selectedHallId}
              selectedTableId={selectedTableId}
              loading={floorLoading}
              onSelectHall={setSelectedHallId}
              onSelectTable={selectTable}
            />
          )}
          {tab === 'orders' && (
            <OrdersBoard
              halls={floorHalls}
              loading={floorLoading}
              onOpenTable={(table) => {
                void selectTable(table);
              }}
            />
          )}
          {tab === 'menu' && (
            <MenuGrid
              categories={categories}
              categoryId={categoryId}
              products={filteredProducts}
              loading={menuLoading}
              search={productSearch}
              onSearch={(v) => {
                setProductSearch(v);
                if (v.trim()) setCategoryId('all');
              }}
              onSelectCategory={setCategoryId}
              onProductClick={handleProductClick}
              onProductInfo={setInfoProduct}
            />
          )}
          {tab === 'payment' && (
            <PaymentPanel
              customerQuery={customerQuery}
              customer={customer}
              discountCode={discountCode}
              bonusToRedeem={bonusToRedeem}
              paymentTypes={paymentTypes}
              splitPayments={splitPayments}
              displayTotal={amountDue}
              remaining={remaining}
              discountAmount={payPreview.discountAmount}
              bonusSpent={payPreview.bonusSpent}
              subtotal={payPreview.subtotal}
              busy={busy}
              canPay={!!currentOrder && !!shiftId}
              onCustomerQuery={setCustomerQuery}
              onLookup={lookupCustomer}
              onDiscountCode={setDiscountCode}
              onBonus={setBonusToRedeem}
              onUpdateSplit={(index, field, value) =>
                setSplitPayments((prev) =>
                  prev.map((p, i) => (i === index ? { ...p, [field]: value } : p)),
                )
              }
              onAddSplit={() =>
                setSplitPayments((prev) => [
                  ...prev,
                  { paymentTypeId: paymentTypes[0]?.id ?? '', amount: '' },
                ])
              }
              onRemoveSplit={(index) =>
                setSplitPayments((prev) => prev.filter((_, i) => i !== index))
              }
              onFillRemaining={(index) => {
                const others = splitPayments.reduce(
                  (s, p, i) => (i === index ? s : s + (parseFloat(p.amount) || 0)),
                  0,
                );
                const fill = Math.max(0, Math.round((amountDue - others) * 100) / 100);
                setSplitPayments((prev) =>
                  prev.map((p, i) => (i === index ? { ...p, amount: fill.toFixed(2) } : p)),
                );
              }}
              onPay={payOrder}
            />
          )}
        </div>

        <CartSidebar
          cart={cart}
          currentOrder={currentOrder}
          tableLabel={selectedTableName}
          displayTotal={
            currentOrder && cart.length === 0
              ? num(currentOrder.total)
              : cartTotal + (currentOrder ? num(currentOrder.subtotal) : 0)
          }
          busy={busy}
          onChangeQty={changeQty}
          onRemove={(key) => setCart((prev) => prev.filter((i) => i.key !== key))}
          onNewOrder={newOrder}
          onCreateOrder={createOrder}
          onAddItems={addItemsToOrder}
          onSendKitchen={sendToKitchen}
          onGoPay={() => setTab('payment')}
        />
      </div>

      {infoProduct && (
        <ProductInfoModal
          product={infoProduct}
          onClose={() => setInfoProduct(null)}
          onAdd={() => {
            const p = infoProduct;
            setInfoProduct(null);
            handleProductClick(p);
          }}
        />
      )}
      {modifierProduct && (
        <ModifiersModal
          product={modifierProduct}
          selections={modifierSelections}
          onToggle={toggleModifier}
          onConfirm={confirmModifiers}
          onClose={() => setModifierProduct(null)}
        />
      )}

      {receipt && (
        <ReceiptPreview
          order={receipt}
          hardwareWarning={hardwareWarning}
          onClose={() => {
            setReceipt(null);
            setHardwareWarning(null);
          }}
          onPrint={reprintReceipt}
        />
      )}

      {shiftReport && (
        <ShiftCloseModal
          report={shiftReport}
          closingCash={closingCash}
          busy={busy}
          onClosingCash={setClosingCash}
          onConfirm={confirmCloseShift}
          onCancel={() => setShiftReport(null)}
        />
      )}
    </div>
  );
}
