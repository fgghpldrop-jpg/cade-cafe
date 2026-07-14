import AsyncStorage from '@react-native-async-storage/async-storage';

const SYNC_QUEUE_KEY = 'cade_sync_queue';
const DEVICE_ID_KEY = 'cade_device_id';

export async function getDeviceId(): Promise<string> {
  let id = await AsyncStorage.getItem(DEVICE_ID_KEY);
  if (!id) {
    id = `device_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    await AsyncStorage.setItem(DEVICE_ID_KEY, id);
  }
  return id;
}

export interface SyncQueueItem {
  id: string;
  clientOrderId: string;
  version: number;
  payload: unknown;
  createdAt: string;
}

export async function getSyncQueue(): Promise<SyncQueueItem[]> {
  const raw = await AsyncStorage.getItem(SYNC_QUEUE_KEY);
  return raw ? JSON.parse(raw) : [];
}

export async function enqueueSync(item: Omit<SyncQueueItem, 'id' | 'createdAt'>) {
  const queue = await getSyncQueue();
  queue.push({
    ...item,
    id: `sync_${Date.now()}`,
    createdAt: new Date().toISOString(),
  });
  await AsyncStorage.setItem(SYNC_QUEUE_KEY, JSON.stringify(queue));
}

export async function processSyncQueue(syncFn: (item: SyncQueueItem) => Promise<boolean>) {
  const queue = await getSyncQueue();
  const remaining: SyncQueueItem[] = [];

  for (const item of queue) {
    try {
      const success = await syncFn(item);
      if (!success) remaining.push(item);
    } catch {
      remaining.push(item);
    }
  }

  await AsyncStorage.setItem(SYNC_QUEUE_KEY, JSON.stringify(remaining));
  return { processed: queue.length - remaining.length, remaining: remaining.length };
}

export async function cacheProducts(products: unknown[]) {
  await AsyncStorage.setItem('cade_products', JSON.stringify(products));
}

export async function getCachedProducts<T>(): Promise<T[]> {
  const raw = await AsyncStorage.getItem('cade_products');
  return raw ? JSON.parse(raw) : [];
}
