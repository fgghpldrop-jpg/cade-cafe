import type { Product } from '../types';
import { fmt, num } from '../helpers';

interface Props {
  product: Product;
  selections: Record<string, string[]>;
  onToggle: (groupId: string, modifierId: string, maxSelect: number) => void;
  onConfirm: () => void;
  onClose: () => void;
}

export function ModifiersModal({ product, selections, onToggle, onConfirm, onClose }: Props) {
  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>{product.name}</h3>
        {product.modifierLinks?.map((link) => {
          const g = link.group;
          const selected = selections[g.id] ?? [];
          return (
            <div key={g.id} className="modifier-group">
              <div className="modifier-group-title">
                {g.name}
                {g.isRequired && <span className="required"> *</span>}
                <span className="modifier-hint">
                  {g.minSelect > 0 && `мин. ${g.minSelect}`}
                  {g.maxSelect > 1 && ` макс. ${g.maxSelect}`}
                </span>
              </div>
              <div className="modifier-options">
                {g.modifiers
                  .filter((m) => m.isActive !== false)
                  .map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      className={`modifier-option touch ${selected.includes(m.id) ? 'selected' : ''}`}
                      onClick={() => onToggle(g.id, m.id, g.maxSelect)}
                    >
                      <span>{m.name}</span>
                      {num(m.price) > 0 && <span>+{fmt(num(m.price))}</span>}
                    </button>
                  ))}
              </div>
            </div>
          );
        })}
        <div className="modal-actions">
          <button type="button" className="btn-secondary touch" onClick={onClose}>
            Отмена
          </button>
          <button type="button" className="btn-primary touch" onClick={onConfirm}>
            В корзину
          </button>
        </div>
      </div>
    </div>
  );
}
