import type { FloorHall, FloorTable } from '../types';
import { fmt, num } from '../helpers';

interface Props {
  halls: FloorHall[];
  loading: boolean;
  onOpenTable: (table: FloorTable) => void;
}

export function OrdersBoard({ halls, loading, onOpenTable }: Props) {
  const occupied: { hall: string; table: FloorTable }[] = [];
  for (const hall of halls) {
    for (const table of hall.tables) {
      if (table.status === 'OCCUPIED' && table.currentOrder) {
        occupied.push({ hall: hall.name, table });
      }
    }
  }

  if (loading) {
    return (
      <div className="pane">
        <div className="skeleton-grid">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="skeleton-card wide" />
          ))}
        </div>
      </div>
    );
  }

  if (occupied.length === 0) {
    return (
      <div className="pane">
        <div className="empty-hero">
          <strong>Нет открытых заказов</strong>
          <span>Выберите свободный стол на карте зала</span>
        </div>
      </div>
    );
  }

  return (
    <div className="pane orders-pane">
      <div className="pane-toolbar">
        <h2 className="pane-title">Активные заказы</h2>
        <span className="stat busy">{occupied.length}</span>
      </div>
      <div className="orders-list">
        {occupied.map(({ hall, table }) => (
          <button
            key={table.id}
            type="button"
            className="order-row"
            onClick={() => onOpenTable(table)}
          >
            <div className="order-row-left">
              <span className="order-table">{table.name}</span>
              <span className="order-hall">{hall}</span>
            </div>
            <div className="order-row-mid">
              <span className="order-status">{table.currentOrder!.status}</span>
              <span className="order-items">{table.currentOrder!.itemCount} поз.</span>
            </div>
            <div className="order-row-right">
              <strong>{fmt(num(table.currentOrder!.total))} BYN</strong>
              <span className="order-open">Открыть →</span>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
