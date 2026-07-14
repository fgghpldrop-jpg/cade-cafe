import type { Order } from '../types';
import { fmt, num } from '../helpers';

interface Props {
  order: Order;
  hardwareWarning?: string | null;
  onClose: () => void;
  onPrint: () => void;
}

export function ReceiptPreview({ order, hardwareWarning, onClose, onPrint }: Props) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal receipt-modal" onClick={(e) => e.stopPropagation()}>
        <h3>Чек #{order.id.slice(-6)}</h3>
        <div className="receipt-meta">
          {order.outlet?.name && <div>{order.outlet.name}</div>}
          {order.table?.name && <div>Стол: {order.table.name}</div>}
        </div>
        <div className="receipt-lines">
          {(order.items ?? []).map((item) => (
            <div key={item.id} className="receipt-line">
              <span>
                {item.name} ×{num(item.quantity)}
              </span>
              <span>{fmt(num(item.total))}</span>
            </div>
          ))}
        </div>
        {num(order.discountAmount) > 0 && (
          <div className="receipt-line muted">
            <span>Скидка</span>
            <span>−{fmt(num(order.discountAmount))}</span>
          </div>
        )}
        <div className="receipt-total">
          <span>Итого</span>
          <strong>{fmt(num(order.total))} BYN</strong>
        </div>
        <div className="receipt-payments">
          {(order.payments ?? []).map((p) => (
            <div key={p.id} className="receipt-line">
              <span>
                {p.paymentType?.name ?? 'Оплата'}
                {p.fiscalReceipt ? ` · ${p.fiscalReceipt}` : ''}
              </span>
              <span>{fmt(num(p.amount))}</span>
            </div>
          ))}
        </div>
        {hardwareWarning && <p className="receipt-warn">{hardwareWarning}</p>}
        <div className="modal-actions">
          <button type="button" className="btn-secondary touch" onClick={onClose}>
            Закрыть
          </button>
          <button type="button" className="btn-primary touch" onClick={onPrint}>
            Печать
          </button>
        </div>
      </div>
    </div>
  );
}
