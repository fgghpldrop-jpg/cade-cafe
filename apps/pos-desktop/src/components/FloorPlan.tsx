import type { FloorHall, FloorTable } from '../types';
import { fmt, num } from '../helpers';

interface Props {
  halls: FloorHall[];
  selectedHallId: string | null;
  selectedTableId: string | null;
  loading: boolean;
  onSelectHall: (id: string) => void;
  onSelectTable: (table: FloorTable) => void;
}

export function FloorPlan({
  halls,
  selectedHallId,
  selectedTableId,
  loading,
  onSelectHall,
  onSelectTable,
}: Props) {
  const selectedHall = halls.find((h) => h.id === selectedHallId) ?? halls[0] ?? null;
  const tables = (selectedHall?.tables ?? []).filter((t) => t.isActive);
  const free = tables.filter((t) => t.status === 'FREE').length;
  const busy = tables.length - free;

  if (loading) {
    return (
      <div className="pane hall-pane">
        <div className="skeleton-grid">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="skeleton-card" />
          ))}
        </div>
      </div>
    );
  }

  if (!selectedHall) {
    return <div className="empty-hero">Нет залов — создайте их в Admin</div>;
  }

  const hasPositions = tables.some((t) => t.posX > 0 || t.posY > 0);
  const maxX = Math.max(...tables.map((t) => t.posX), 0);
  const maxY = Math.max(...tables.map((t) => t.posY), 0);

  return (
    <div className="pane hall-pane">
      <div className="pane-toolbar">
        <div className="hall-switch">
          {halls.map((h) => (
            <button
              key={h.id}
              type="button"
              className={`chip ${selectedHall.id === h.id ? 'active' : ''}`}
              onClick={() => onSelectHall(h.id)}
            >
              {h.name}
            </button>
          ))}
        </div>
        <div className="hall-stats">
          <span className="stat free">{free} свободно</span>
          <span className="stat busy">{busy} занято</span>
        </div>
      </div>

      <div className="floor-stage">
        <div className="floor-glow" aria-hidden />
        <div
          className={hasPositions ? 'table-grid-pos' : 'table-grid-auto'}
          style={
            hasPositions
              ? {
                  gridTemplateColumns: `repeat(${maxX + 1}, minmax(110px, 1fr))`,
                  gridTemplateRows: `repeat(${maxY + 1}, minmax(100px, auto))`,
                }
              : undefined
          }
        >
          {tables.map((table) => {
            const occupied = table.status === 'OCCUPIED';
            const selected = selectedTableId === table.id;
            return (
              <button
                key={table.id}
                type="button"
                className={`table-tile ${occupied ? 'occ' : 'free'} ${selected ? 'sel' : ''}`}
                style={
                  hasPositions
                    ? { gridColumn: table.posX + 1, gridRow: table.posY + 1 }
                    : undefined
                }
                onClick={() => onSelectTable(table)}
              >
                <span className="table-num">{table.name}</span>
                <span className="table-meta">{table.seats} мест</span>
                {occupied && table.currentOrder ? (
                  <>
                    <span className="table-sum">{fmt(num(table.currentOrder.total))} BYN</span>
                    <span className="table-badge">занят</span>
                  </>
                ) : (
                  <span className="table-badge soft">свободен</span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
