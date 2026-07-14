import type { CartItem, Order } from '../types';
import { cartItemTotal, fmt, num } from '../helpers';

interface Props {
  cart: CartItem[];
  currentOrder: Order | null;
  displayTotal: number;
  tableLabel?: string | null;
  busy: boolean;
  onChangeQty: (key: string, delta: number) => void;
  onRemove: (key: string) => void;
  onNewOrder: () => void;
  onCreateOrder: () => void;
  onAddItems: () => void;
  onSendKitchen: () => void;
  onGoPay: () => void;
}

export function CartSidebar({
  cart,
  currentOrder,
  displayTotal,
  tableLabel,
  busy,
  onChangeQty,
  onRemove,
  onNewOrder,
  onCreateOrder,
  onAddItems,
  onSendKitchen,
  onGoPay,
}: Props) {
  const showingOrderItems = !!currentOrder?.items?.length && cart.length === 0;

  return (
    <aside className="ticket">
      <div className="ticket-head">
        <div>
          <p className="ticket-eyebrow">Заказ</p>
          <h2>{tableLabel ? `Стол ${tableLabel}` : 'Без стола'}</h2>
        </div>
        {(currentOrder || cart.length > 0) && (
          <button type="button" className="btn-ghost-dark touch" onClick={onNewOrder}>
            Сброс
          </button>
        )}
      </div>

      {currentOrder && (
        <div className="ticket-badge">
          #{currentOrder.id.slice(-6)} · {currentOrder.status}
        </div>
      )}

      <div className="ticket-body">
        {showingOrderItems
          ? currentOrder!.items!.map((item) => (
              <div key={item.id} className="ticket-line">
                <div>
                  <div className="ticket-name">{item.name}</div>
                  {item.modifiers && item.modifiers.length > 0 && (
                    <div className="ticket-mods">{item.modifiers.map((m) => m.name).join(', ')}</div>
                  )}
                </div>
                <div className="ticket-right">
                  <span>×{num(item.quantity)}</span>
                  <strong>{fmt(num(item.total))}</strong>
                </div>
              </div>
            ))
          : cart.map((item) => (
              <div key={item.key} className="ticket-line">
                <div>
                  <div className="ticket-name">{item.name}</div>
                  {item.modifiers.length > 0 && (
                    <div className="ticket-mods">{item.modifiers.map((m) => m.name).join(', ')}</div>
                  )}
                  <div className="qty-pill">
                    <button type="button" onClick={() => onChangeQty(item.key, -1)}>
                      −
                    </button>
                    <span>{item.quantity}</span>
                    <button type="button" onClick={() => onChangeQty(item.key, 1)}>
                      +
                    </button>
                    <button type="button" className="qty-x" onClick={() => onRemove(item.key)}>
                      ×
                    </button>
                  </div>
                </div>
                <strong>{fmt(cartItemTotal(item))}</strong>
              </div>
            ))}
        {!cart.length && !showingOrderItems && (
          <div className="ticket-empty">Добавьте блюда из меню</div>
        )}
      </div>

      <div className="ticket-foot">
        <div className="ticket-total">
          <span>Итого</span>
          <strong>{fmt(displayTotal)} <small>BYN</small></strong>
        </div>
        <div className="ticket-actions">
          {!currentOrder && (
            <button
              type="button"
              className="btn-accent touch"
              disabled={busy || cart.length === 0}
              onClick={onCreateOrder}
            >
              Создать заказ
            </button>
          )}
          {currentOrder && cart.length > 0 && (
            <button type="button" className="btn-accent touch" disabled={busy} onClick={onAddItems}>
              Добавить к заказу
            </button>
          )}
          {currentOrder && (
            <>
              <button type="button" className="btn-soft touch" disabled={busy} onClick={onSendKitchen}>
                На кухню
              </button>
              <button type="button" className="btn-pay-glow touch" disabled={busy} onClick={onGoPay}>
                Оплата
              </button>
            </>
          )}
        </div>
      </div>
    </aside>
  );
}
