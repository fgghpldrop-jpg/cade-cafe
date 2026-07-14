import { useRef } from 'react';
import type { Category, Product } from '../types';
import {
  extractCompositionPreview,
  extractKbjuShort,
  fmt,
  productPrice,
  splitProductLabel,
} from '../helpers';

interface Props {
  categories: Category[];
  categoryId: string;
  products: Product[];
  loading: boolean;
  search: string;
  onSearch: (v: string) => void;
  onSelectCategory: (id: string) => void;
  onProductClick: (product: Product) => void;
  onProductInfo: (product: Product) => void;
}

export function MenuGrid({
  categories,
  categoryId,
  products,
  loading,
  search,
  onSearch,
  onSelectCategory,
  onProductClick,
  onProductInfo,
}: Props) {
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressed = useRef(false);

  const clearLongPress = () => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  };

  return (
    <div className="pane menu-pane">
      <div className="menu-layout">
        <aside className="cat-rail">
          {categories.map((c) => (
            <button
              key={c.id}
              type="button"
              className={`cat-item ${categoryId === c.id ? 'active' : ''}`}
              onClick={() => onSelectCategory(c.id)}
            >
              <span className="cat-item-name">{c.name}</span>
            </button>
          ))}
        </aside>
        <div className="menu-main">
          <div className="menu-search">
            <input
              type="search"
              placeholder="Поиск: название, состав, сироп, 250…"
              value={search}
              onChange={(e) => onSearch(e.target.value)}
              autoFocus
            />
            {search.trim() && (
              <button
                type="button"
                className="menu-search-clear"
                onClick={() => onSearch('')}
                aria-label="Очистить поиск"
              >
                ✕
              </button>
            )}
          </div>
          {search.trim() && (
            <div className="menu-search-hint">Поиск по всему меню · найдено {products.length}</div>
          )}
          {loading ? (
            <div className="skeleton-grid products">
              {Array.from({ length: 12 }).map((_, i) => (
                <div key={i} className="skeleton-card" />
              ))}
            </div>
          ) : (
            <div className="products-grid">
              {products.map((p, i) => {
                const { base, size } = splitProductLabel(p.name, p.unit);
                const kbju = extractKbjuShort(p.description);
                const preview = extractCompositionPreview(p.description);
                return (
                  <div
                    key={p.id}
                    className="product-tile-wrap"
                    style={{ animationDelay: `${Math.min(i, 12) * 30}ms` }}
                  >
                    <button
                      type="button"
                      className="product-tile"
                      onClick={() => {
                        if (longPressed.current) {
                          longPressed.current = false;
                          return;
                        }
                        onProductClick(p);
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        onProductInfo(p);
                      }}
                      onPointerDown={() => {
                        longPressed.current = false;
                        clearLongPress();
                        longPressTimer.current = setTimeout(() => {
                          longPressed.current = true;
                          onProductInfo(p);
                        }, 450);
                      }}
                      onPointerUp={clearLongPress}
                      onPointerLeave={clearLongPress}
                      onPointerCancel={clearLongPress}
                    >
                      <div className="product-tile-top">
                        <span className="product-tile-letter" aria-hidden>
                          {base.slice(0, 1)}
                        </span>
                        {size && <span className="product-tile-size">{size}</span>}
                      </div>
                      <span className="product-tile-name">{base}</span>
                      {(kbju || preview) && (
                        <span className="product-tile-meta">{kbju || preview}</span>
                      )}
                      {p.modifierLinks && p.modifierLinks.length > 0 && (
                        <span className="product-tile-tag">мод.</span>
                      )}
                      <strong className="product-tile-price">{fmt(productPrice(p))}</strong>
                    </button>
                    <button
                      type="button"
                      className="product-tile-info"
                      title="Состав и КБЖУ"
                      aria-label={`Инфо ${base}`}
                      onClick={(e) => {
                        e.stopPropagation();
                        onProductInfo(p);
                      }}
                    >
                      i
                    </button>
                  </div>
                );
              })}
              {products.length === 0 && (
                <div className="empty-hero compact">
                  {search.trim()
                    ? 'Ничего не найдено — попробуйте другое слово'
                    : 'В категории пока пусто'}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
