import type { ShiftReport } from '../types';
import { fmt, num } from '../helpers';

interface Props {
  report: ShiftReport;
  closingCash: string;
  busy: boolean;
  onClosingCash: (v: string) => void;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ShiftCloseModal({
  report,
  closingCash,
  busy,
  onClosingCash,
  onConfirm,
  onCancel,
}: Props) {
  const expected = num(report.summary.expectedCash);

  return (
    <div className="modal-overlay" onClick={onCancel}>
      <div className="modal shift-modal" onClick={(e) => e.stopPropagation()}>
        <h3>Закрытие смены — Z-отчёт</h3>
        <div className="receipt-meta">
          <div>{report.shift.outlet.name}</div>
          <div>
            {report.shift.cashier.firstName} {report.shift.cashier.lastName}
          </div>
        </div>
        <div className="z-summary">
          <div className="receipt-line">
            <span>Заказов</span>
            <span>{report.summary.orderCount}</span>
          </div>
          <div className="receipt-line">
            <span>Отменено</span>
            <span>{report.summary.voidedCount}</span>
          </div>
          <div className="receipt-line">
            <span>Выручка</span>
            <span>{fmt(num(report.summary.totalSales))} BYN</span>
          </div>
          <div className="receipt-line">
            <span>Наличные продажи</span>
            <span>{fmt(num(report.summary.cashSales))} BYN</span>
          </div>
          <div className="receipt-line">
            <span>Ожидаемая касса</span>
            <strong>{fmt(expected)} BYN</strong>
          </div>
        </div>
        <div className="payment-section">
          <h4>По типам оплаты</h4>
          {report.paymentsByType.map((p) => (
            <div key={p.code} className="receipt-line">
              <span>{p.name}</span>
              <span>{fmt(num(p.amount))} BYN</span>
            </div>
          ))}
        </div>
        <label className="field-label">
          Фактическая наличность
          <input
            type="number"
            min={0}
            step="0.01"
            value={closingCash}
            onChange={(e) => onClosingCash(e.target.value)}
          />
        </label>
        {closingCash !== '' && (
          <div className={`remaining ${Math.abs(parseFloat(closingCash) - expected) > 0.01 ? 'warn' : 'ok'}`}>
            Расхождение: {fmt(parseFloat(closingCash || '0') - expected)} BYN
          </div>
        )}
        <div className="modal-actions">
          <button type="button" className="btn-secondary touch" disabled={busy} onClick={onCancel}>
            Отмена
          </button>
          <button
            type="button"
            className="btn-primary touch"
            disabled={busy || closingCash === ''}
            onClick={onConfirm}
          >
            Закрыть смену
          </button>
        </div>
      </div>
    </div>
  );
}
