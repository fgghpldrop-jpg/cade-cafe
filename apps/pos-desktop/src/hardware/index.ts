export interface Printer {
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  print(text: string): Promise<void>;
  printReceipt(lines: string[]): Promise<void>;
}

export interface Scale {
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  readWeight(): Promise<number>;
  tare(): Promise<void>;
}

export interface Scanner {
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  onScan(callback: (barcode: string) => void): void;
  offScan(): void;
}

export interface FiscalSaleItem {
  name: string;
  quantity: number;
  price: number;
  total: number;
}

export interface FiscalSaleData {
  items: FiscalSaleItem[];
  total: number;
  payments: { type: string; amount: number }[];
}

export interface FiscalDevice {
  connect(): Promise<void>;
  disconnect(): Promise<void>;
  registerSale(data: FiscalSaleData): Promise<string>;
  printZReport(): Promise<void>;
}

class MockPrinter implements Printer {
  private connected = false;

  async connect(): Promise<void> {
    this.connected = true;
    console.log('[MockPrinter] connected');
  }

  async disconnect(): Promise<void> {
    this.connected = false;
    console.log('[MockPrinter] disconnected');
  }

  async print(text: string): Promise<void> {
    if (!this.connected) throw new Error('Printer not connected');
    console.log('[MockPrinter] print:', text);
  }

  async printReceipt(lines: string[]): Promise<void> {
    if (!this.connected) throw new Error('Printer not connected');
    console.log('[MockPrinter] receipt:\n' + lines.join('\n'));
  }
}

class MockScale implements Scale {
  private connected = false;
  private tareWeight = 0;

  async connect(): Promise<void> {
    this.connected = true;
    console.log('[MockScale] connected');
  }

  async disconnect(): Promise<void> {
    this.connected = false;
    console.log('[MockScale] disconnected');
  }

  async readWeight(): Promise<number> {
    if (!this.connected) throw new Error('Scale not connected');
    return Math.max(0, 0.25 - this.tareWeight);
  }

  async tare(): Promise<void> {
    this.tareWeight = 0.25;
    console.log('[MockScale] tared');
  }
}

class MockScanner implements Scanner {
  private connected = false;
  private callback: ((barcode: string) => void) | null = null;

  async connect(): Promise<void> {
    this.connected = true;
    console.log('[MockScanner] connected');
  }

  async disconnect(): Promise<void> {
    this.connected = false;
    this.callback = null;
    console.log('[MockScanner] disconnected');
  }

  onScan(callback: (barcode: string) => void): void {
    this.callback = callback;
  }

  offScan(): void {
    this.callback = null;
  }

  /** Simulate a barcode scan (for testing). */
  simulateScan(barcode: string): void {
    if (this.connected && this.callback) this.callback(barcode);
  }
}

class MockFiscalDevice implements FiscalDevice {
  private connected = false;

  async connect(): Promise<void> {
    this.connected = true;
    console.log('[MockFiscalDevice] connected');
  }

  async disconnect(): Promise<void> {
    this.connected = false;
    console.log('[MockFiscalDevice] disconnected');
  }

  async registerSale(data: FiscalSaleData): Promise<string> {
    if (!this.connected) throw new Error('Fiscal device not connected');
    const receiptId = `MOCK-${Date.now()}`;
    console.log('[MockFiscalDevice] sale registered:', receiptId, data);
    return receiptId;
  }

  async printZReport(): Promise<void> {
    if (!this.connected) throw new Error('Fiscal device not connected');
    console.log('[MockFiscalDevice] Z-report printed');
  }
}

export interface HardwareManager {
  printer: Printer;
  scale: Scale;
  scanner: Scanner;
  fiscal: FiscalDevice;
}

export const hardwareManager: HardwareManager = {
  printer: new MockPrinter(),
  scale: new MockScale(),
  scanner: new MockScanner(),
  fiscal: new MockFiscalDevice(),
};
