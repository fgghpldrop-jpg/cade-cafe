import type { Customer, PaymentType, SplitPayment } from '../types';
import { fmt } from '../helpers';

interface Props {
  customerQuery: string;
  customer: Customer | null;
  discountCode: string;
  bonusToRedeem: string;
  paymentTypes: PaymentType[];
  splitPayments: SplitPayment[];
  displayTotal: number;
  remaining: number;
  subtotal: number;
  discountAmount: number;
  bonusSpent: number;
  busy: boolean;
  canPay: boolean;
  onCustomerQuery: (v: string) => void;
  onLookup: () => void;
  onDiscountCode: (v: string) => void;
  onBonus: (v: string) => void;
  onUpdateSplit: (index: number, field: keyof SplitPayment, value: string) => void;
  onAddSplit: () => void;
  onRemoveSplit: (index: number) => void;
  onFillRemaining: (index: number) => void;
  onPay: () => void;
}

export function PaymentPanel(props: Props) {
  const {
    customerQuery,
    customer,
    discountCode,
    bonusToRedeem,
    paymentTypes,
    splitPayments,
    displayTotal,
    remaining,
    subtotal,
    discountAmount,
    bonusSpent,
    busy,
    canPay,
    onCustomerQuery,
    onLookup,
    onDiscountCode,
    onBonus,
    onUpdateSplit,
    onAddSplit,
    onRemoveSplit,
    onFillRemaining,
    onPay,
  } = props;

  return (
    <div className="pane payment-view">
      <div className="pane-toolbar">
        <h2 className="pane-title">Оплата</h2>
      </div>

      <div className="payment-section">
        <h3>Клиент и лояльность</h3>
        <div className="input-row">
          <input
            type="text"
            placeholder="Телефон или карта"
            value={customerQuery}
            onChange={(e) => onCustomerQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && onLookup()}
          />
          <button type="button" className="btn-accent touch" disabled={busy} onClick={onLookup}>
            Найти
          </button>
        </div>
        {customer && (
          <div className="customer-card">
            <div className="customer-name">{customer.name}</div>
            <div className="customer-meta">
              <span>{customer.phone}</span>
              <span>Бонусы: {customer.bonusBalance}</span>
              {customer.discountGroup && <span>{customer.discountGroup.name}</span>}
            </div>
          </div>
        )}
        <label className="field-label" style={{ marginTop: '0.85rem' }}>
          Промокод
          <input value={discountCode} onChange={(e) => onDiscountCode(e.target.value)} />
        </label>
        <label className="field-label">
          Списать бонусов
          <input
            type="number"
            min={0}
            max={customer?.bonusBalance ?? 0}
            value={bonusToRedeem}
            onChange={(e) => onBonus(e.target.value)}
          />
        </label>
      </div>

      <div className="payment-section">
        <h3>Способы оплаты</h3>
        <div className="payment-breakdown">
          <div>
            <span>Сумма заказа</span>
            <span>{fmt(subtotal)}</span>
          </div>
          {discountAmount > 0.001 && (
            <div className="discount">
              <span>Скидка</span>
              <span>−{fmt(discountAmount)}</span>
            </div>
          )}
          {bonusSpent > 0 && (
            <div className="discount">
              <span>Бонусы</span>
              <span>−{fmt(bonusSpent)}</span>
            </div>
          )}
        </div>
        <div className="payment-total-row">
          <span>К оплате</span>
          <strong>{fmt(displayTotal)} BYN</strong>
        </div>
        {splitPayments.map((sp, idx) => (
          <div key={idx} className="split-payment-row">
            <select
              value={sp.paymentTypeId}
              onChange={(e) => onUpdateSplit(idx, 'paymentTypeId', e.target.value)}
            >
              {paymentTypes.map((pt) => (
                <option key={pt.id} value={pt.id}>
                  {pt.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              step="0.01"
              min="0"
              placeholder="Сумма"
              value={sp.amount}
              onChange={(e) => onUpdateSplit(idx, 'amount', e.target.value)}
            />
            <button type="button" className="btn-small touch" onClick={() => onFillRemaining(idx)}>
              Остаток
            </button>
            {splitPayments.length > 1 && (
              <button
                type="button"
                className="btn-small btn-danger touch"
                onClick={() => onRemoveSplit(idx)}
              >
                ×
              </button>
            )}
          </div>
        ))}
        <div className="split-payment-footer">
          <button type="button" className="btn-soft touch" onClick={onAddSplit}>
            + Разделить
          </button>
          <span className={`remaining ${remaining > 0.01 ? 'warn' : 'ok'}`}>
            Осталось {fmt(remaining)} BYN
          </span>
        </div>
      </div>

      <button
        type="button"
        className="btn-pay-glow touch"
        disabled={busy || !canPay}
        onClick={onPay}
      >
        {canPay ? `Принять ${fmt(displayTotal)} BYN` : 'Нужны заказ и смена'}
      </button>
    </div>
  );
}
