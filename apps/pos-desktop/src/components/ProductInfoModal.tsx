import type { Product } from '../types';
import { extractCompositionPreview, extractKbjuShort, fmt, productPrice, splitProductLabel } from '../helpers';

interface Props {
  product: Product;
  onAdd: () => void;
  onClose: () => void;
}

export function ProductInfoModal({ product, onAdd, onClose }: Props) {
  const { base, size } = splitProductLabel(product.name, product.unit);
  const kbju = extractKbjuShort(product.description);
  const preview = extractCompositionPreview(product.description);

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal product-info-modal" onClick={(e) => e.stopPropagation()}>
        <div className="product-info-head">
          <div>
            <h3>{base}</h3>
            {size && <span className="product-info-size">{size}</span>}
          </div>
          <strong className="product-info-price">{fmt(productPrice(product))}</strong>
        </div>

        {kbju && (
          <div className="product-info-kbju" aria-label="КБЖУ">
            {kbju}
          </div>
        )}

        {product.description ? (
          <div className="product-info-body">
            {product.description.split('\n').map((line, i) =>
              line.trim() ? (
                <p key={i} className={/^КБЖУ/i.test(line) ? 'kbju-line' : undefined}>
                  {line}
                </p>
              ) : (
                <br key={i} />
              ),
            )}
          </div>
        ) : (
          <p className="muted">{preview || 'Нет описания'}</p>
        )}

        <div className="modal-actions">
          <button type="button" className="btn-secondary touch" onClick={onClose}>
            Закрыть
          </button>
          <button type="button" className="btn-primary touch" onClick={onAdd}>
            В корзину
          </button>
        </div>
      </div>
    </div>
  );
}
