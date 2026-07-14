'use client';

import { use, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

interface MenuItem {
  id: string; name: string; description?: string | null; imageUrl?: string | null; price: number | null;
}
interface MenuCategory { id: string; name: string; items: MenuItem[] }
interface Outlet { id: string; name: string }
interface Menu {
  organization: {
    name: string; currency: string;
    menuLogoUrl?: string | null;
    menuPrimaryColor?: string;
    menuShowPrices?: boolean;
  };
  outlets: Outlet[];
  categories: MenuCategory[];
}

export default function MenuPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const searchParams = useSearchParams();
  const outletId = searchParams.get('outletId');
  const [menu, setMenu] = useState<Menu | null>(null);
  const [error, setError] = useState(false);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [checkout, setCheckout] = useState(false);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [comment, setComment] = useState('');
  const [orderDone, setOrderDone] = useState(false);

  useEffect(() => {
    const url = `${API_URL}/api/v1/public/menu/${slug}${outletId ? `?outletId=${outletId}` : ''}`;
    fetch(url)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then(setMenu)
      .catch(() => setError(true));
  }, [slug, outletId]);

  const color = menu?.organization.menuPrimaryColor ?? '#2563eb';
  const fmt = (v: number) =>
    new Intl.NumberFormat('ru-BY', { style: 'currency', currency: menu?.organization.currency ?? 'BYN' }).format(v);
  const cartItems = Object.entries(cart).filter(([, q]) => q > 0);
  const cartCount = cartItems.reduce((s, [, n]) => s + n, 0);
  const cartTotal = cartItems.reduce((s, [id, q]) => {
    const item = menu?.categories.flatMap((c) => c.items).find((i) => i.id === id);
    return s + (item?.price ?? 0) * q;
  }, 0);

  const add = (id: string) => setCart((c) => ({ ...c, [id]: (c[id] ?? 0) + 1 }));
  const remove = (id: string) => setCart((c) => {
    const n = (c[id] ?? 0) - 1;
    const next = { ...c };
    if (n <= 0) delete next[id]; else next[id] = n;
    return next;
  });

  async function submitOrder() {
    if (!menu || !outletId || cartItems.length === 0) return;
    const res = await fetch(`${API_URL}/api/v1/public/menu/${slug}/order`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        outletId,
        customerName: name || undefined,
        customerPhone: phone || undefined,
        comment: comment || undefined,
        items: cartItems.map(([productId, quantity]) => ({ productId, quantity })),
      }),
    });
    if (res.ok) {
      setOrderDone(true);
      setCart({});
      setCheckout(false);
    }
  }

  if (error) return <div className="min-h-screen flex items-center justify-center text-slate-500">Меню недоступно</div>;
  if (!menu) return <div className="min-h-screen flex items-center justify-center text-slate-400">Загрузка меню…</div>;

  if (orderDone) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center" style={{ backgroundColor: `${color}10` }}>
        <div className="bg-white rounded-2xl p-8 shadow-lg max-w-sm">
          <p className="text-2xl font-bold mb-2" style={{ color }}>Заказ принят!</p>
          <p className="text-slate-600">Официант скоро подойдёт к вашему столику.</p>
          <button onClick={() => setOrderDone(false)} className="mt-6 px-6 py-2 rounded-full text-white" style={{ backgroundColor: color }}>Новый заказ</button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-28">
      <header className="bg-white border-b sticky top-0 z-10 px-5 py-4" style={{ borderBottomColor: `${color}30` }}>
        <div className="max-w-2xl mx-auto flex items-center gap-4">
          {menu.organization.menuLogoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={menu.organization.menuLogoUrl} alt="" className="w-12 h-12 rounded-xl object-cover" />
          )}
          <div>
            <h1 className="text-xl font-bold" style={{ color }}>{menu.organization.name}</h1>
            <p className="text-sm text-slate-500">Электронное меню</p>
          </div>
        </div>
      </header>

      <div className="max-w-2xl mx-auto p-4 space-y-8">
        {menu.categories.map((cat) => (
          <section key={cat.id}>
            <h2 className="font-semibold text-lg mb-3" style={{ color }}>{cat.name}</h2>
            <div className="space-y-3">
              {cat.items.map((item) => (
                <div key={item.id} className="bg-white border rounded-xl p-4 flex gap-4 items-center shadow-sm">
                  {item.imageUrl && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={item.imageUrl} alt={item.name} className="w-16 h-16 rounded-lg object-cover" />
                  )}
                  <div className="flex-1">
                    <p className="font-medium">{item.name}</p>
                    {item.description && <p className="text-sm text-slate-500">{item.description}</p>}
                    {menu.organization.menuShowPrices !== false && item.price != null && (
                      <p className="text-sm font-semibold mt-1" style={{ color }}>{fmt(item.price)}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {cart[item.id] ? (
                      <>
                        <button onClick={() => remove(item.id)} className="w-8 h-8 rounded-full bg-slate-100 text-lg">−</button>
                        <span className="w-5 text-center">{cart[item.id]}</span>
                      </>
                    ) : null}
                    <button onClick={() => add(item.id)} className="w-8 h-8 rounded-full text-white text-lg" style={{ backgroundColor: color }}>+</button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>

      {cartCount > 0 && (
        <div className="fixed bottom-0 inset-x-0 bg-white border-t p-4 shadow-lg">
          <div className="max-w-2xl mx-auto">
            {checkout ? (
              <div className="space-y-3">
                <input placeholder="Ваше имя" value={name} onChange={(e) => setName(e.target.value)} className="w-full border rounded-lg px-3 py-2" />
                <input placeholder="Телефон" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full border rounded-lg px-3 py-2" />
                <input placeholder="Комментарий" value={comment} onChange={(e) => setComment(e.target.value)} className="w-full border rounded-lg px-3 py-2" />
                <div className="flex gap-2">
                  <button onClick={() => setCheckout(false)} className="flex-1 py-3 border rounded-xl">Назад</button>
                  <button onClick={submitOrder} disabled={!outletId} className="flex-1 py-3 rounded-xl text-white font-semibold" style={{ backgroundColor: color }}>
                    {outletId ? `Оформить ${fmt(cartTotal)}` : 'Выберите точку в QR'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex justify-between items-center gap-4">
                <div>
                  <span className="text-slate-600">{cartCount} поз.</span>
                  {menu.organization.menuShowPrices !== false && (
                    <span className="ml-2 font-bold" style={{ color }}>{fmt(cartTotal)}</span>
                  )}
                </div>
                <button onClick={() => setCheckout(true)} className="px-6 py-3 rounded-xl text-white font-semibold" style={{ backgroundColor: color }}>
                  Оформить заказ
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
