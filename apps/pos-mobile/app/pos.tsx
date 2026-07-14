import { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  FlatList,
  Alert,
  ScrollView,
} from 'react-native';
import { router } from 'expo-router';
import { io } from 'socket.io-client';
import { api, API_URL } from '../lib/api';
import {
  getDeviceId,
  enqueueSync,
  processSyncQueue,
  cacheProducts,
  getCachedProducts,
} from '../lib/offline';

interface Product {
  id: string;
  name: string;
  prices: { price: number }[];
}

interface CartItem {
  product: Product;
  quantity: number;
}

interface Outlet {
  id: string;
  name: string;
}

export default function PosScreen() {
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [selectedOutlet, setSelectedOutlet] = useState<string | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [shiftId, setShiftId] = useState<string | null>(null);
  const [online, setOnline] = useState(true);
  const [syncPending, setSyncPending] = useState(0);

  const loadData = useCallback(async () => {
    try {
      const outletList = await api<Outlet[]>('/outlets');
      setOutlets(outletList);
      const outletId = selectedOutlet ?? outletList[0]?.id;
      if (outletId && !selectedOutlet) setSelectedOutlet(outletId);

      if (outletId) {
        const prods = await api<Product[]>(`/catalog/products?outletId=${outletId}`);
        setProducts(prods);
        await cacheProducts(prods);
        setOnline(true);

        const shift = await api<{ id: string } | null>(`/shifts/current?outletId=${outletId}`);
        if (shift) setShiftId(shift.id);
      }
    } catch {
      const cached = await getCachedProducts<Product>();
      setProducts(cached);
      setOnline(false);
    }
  }, [selectedOutlet]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!selectedOutlet) return;
    const socket = io(`${API_URL}/realtime`, { query: { outletId: selectedOutlet } });
    socket.on('order:updated', () => loadData());
    return () => { socket.disconnect(); };
  }, [selectedOutlet, loadData]);

  function addToCart(product: Product) {
    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        return prev.map((i) =>
          i.product.id === product.id ? { ...i, quantity: i.quantity + 1 } : i,
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  }

  const total = cart.reduce(
    (sum, i) => sum + Number(i.product.prices[0]?.price ?? 0) * i.quantity,
    0,
  );

  async function openShift() {
    if (!selectedOutlet) return;
    const shift = await api<{ id: string }>('/shifts/open', {
      method: 'POST',
      body: JSON.stringify({ outletId: selectedOutlet, openingCash: 0 }),
    });
    setShiftId(shift.id);
  }

  async function checkout() {
    if (!selectedOutlet || cart.length === 0) return;

    const clientOrderId = `pos_${Date.now()}`;
    const deviceId = await getDeviceId();

    const orderPayload = {
      outletId: selectedOutlet,
      shiftId: shiftId ?? undefined,
      clientOrderId,
      type: 'DINE_IN' as const,
      items: cart.map((i) => ({
        productId: i.product.id,
        quantity: i.quantity,
      })),
    };

    try {
      const order = await api<{ id: string }>('/orders', {
        method: 'POST',
        body: JSON.stringify(orderPayload),
      });

      const paymentTypes = await api<{ id: string; code: string }[]>('/organizations/payment-types');
      const cashType = paymentTypes.find((p) => p.code === 'cash') ?? paymentTypes[0];

      if (cashType) {
        await api(`/orders/${order.id}/pay`, {
          method: 'POST',
          body: JSON.stringify({
            payments: [{ paymentTypeId: cashType.id, amount: total }],
          }),
        });
      }

      setCart([]);
      Alert.alert('Успех', `Заказ оформлен: ${total.toFixed(2)} BYN`);
    } catch {
      await enqueueSync({
        clientOrderId,
        version: 1,
        payload: { order: orderPayload, deviceId },
      });
      setSyncPending((p) => p + 1);
      setCart([]);
      Alert.alert('Офлайн', 'Заказ сохранён и будет синхронизирован');
    }
  }

  async function syncNow() {
    const deviceId = await getDeviceId();
    const result = await processSyncQueue(async (item) => {
      await api('/orders/sync', {
        method: 'POST',
        body: JSON.stringify({
          clientOrderId: item.clientOrderId,
          version: item.version,
          deviceId,
          order: (item.payload as { order: unknown }).order,
        }),
      });
      return true;
    });
    setSyncPending(result.remaining);
    Alert.alert('Синхронизация', `Обработано: ${result.processed}`);
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Cade POS</Text>
        <View style={styles.headerRight}>
          <View style={[styles.badge, online ? styles.online : styles.offline]}>
            <Text style={styles.badgeText}>{online ? 'Онлайн' : 'Офлайн'}</Text>
          </View>
          {syncPending > 0 && (
            <TouchableOpacity onPress={syncNow} style={styles.syncBtn}>
              <Text style={styles.syncText}>Синхр. ({syncPending})</Text>
            </TouchableOpacity>
          )}
          {!shiftId && (
            <TouchableOpacity onPress={openShift} style={styles.shiftBtn}>
              <Text style={styles.shiftText}>Открыть смену</Text>
            </TouchableOpacity>
          )}
          <TouchableOpacity onPress={() => router.replace('/')}>
            <Text style={styles.logout}>Выход</Text>
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.main}>
        <ScrollView style={styles.products}>
          <View style={styles.productGrid}>
            {products.map((p) => (
              <TouchableOpacity
                key={p.id}
                style={styles.productCard}
                onPress={() => addToCart(p)}
              >
                <Text style={styles.productName}>{p.name}</Text>
                <Text style={styles.productPrice}>
                  {Number(p.prices[0]?.price ?? 0).toFixed(2)} BYN
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </ScrollView>

        <View style={styles.cart}>
          <Text style={styles.cartTitle}>Корзина</Text>
          <FlatList
            data={cart}
            keyExtractor={(i) => i.product.id}
            renderItem={({ item }) => (
              <View style={styles.cartItem}>
                <Text style={styles.cartItemName}>{item.product.name}</Text>
                <Text>×{item.quantity}</Text>
                <Text style={styles.cartItemPrice}>
                  {(Number(item.product.prices[0]?.price ?? 0) * item.quantity).toFixed(2)}
                </Text>
              </View>
            )}
            ListEmptyComponent={<Text style={styles.empty}>Пусто</Text>}
          />
          <View style={styles.totalRow}>
            <Text style={styles.totalLabel}>Итого:</Text>
            <Text style={styles.totalValue}>{total.toFixed(2)} BYN</Text>
          </View>
          <TouchableOpacity
            style={[styles.checkoutBtn, cart.length === 0 && styles.checkoutDisabled]}
            onPress={checkout}
            disabled={cart.length === 0}
          >
            <Text style={styles.checkoutText}>Оплатить</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f1f5f9' },
  header: {
    backgroundColor: '#1e293b',
    padding: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerTitle: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  badge: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 4 },
  online: { backgroundColor: '#16a34a' },
  offline: { backgroundColor: '#dc2626' },
  badgeText: { color: '#fff', fontSize: 12 },
  syncBtn: { backgroundColor: '#f59e0b', padding: 8, borderRadius: 4 },
  syncText: { color: '#fff', fontSize: 12 },
  shiftBtn: { backgroundColor: '#2563eb', padding: 8, borderRadius: 4 },
  shiftText: { color: '#fff', fontSize: 12 },
  logout: { color: '#94a3b8', fontSize: 14 },
  main: { flex: 1, flexDirection: 'row' },
  products: { flex: 2, padding: 16 },
  productGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  productCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    width: 140,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  productName: { fontWeight: '600', marginBottom: 8 },
  productPrice: { color: '#2563eb', fontWeight: 'bold' },
  cart: {
    flex: 1,
    backgroundColor: '#fff',
    borderLeftWidth: 1,
    borderColor: '#e2e8f0',
    padding: 16,
  },
  cartTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 16 },
  cartItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderColor: '#f1f5f9',
  },
  cartItemName: { flex: 1 },
  cartItemPrice: { fontWeight: '600' },
  empty: { color: '#94a3b8', textAlign: 'center', marginTop: 32 },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 16,
    paddingTop: 16,
    borderTopWidth: 2,
    borderColor: '#e2e8f0',
  },
  totalLabel: { fontSize: 18 },
  totalValue: { fontSize: 24, fontWeight: 'bold', color: '#2563eb' },
  checkoutBtn: {
    backgroundColor: '#16a34a',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginTop: 16,
  },
  checkoutDisabled: { opacity: 0.5 },
  checkoutText: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
});
