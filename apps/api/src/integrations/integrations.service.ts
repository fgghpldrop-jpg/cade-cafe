import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CacheService } from '../cache/cache.service';
import { Prisma, IntegrationProvider } from '@cade/db';
import { JobsService } from '../jobs/jobs.service';
export interface FiscalReceiptRequest {
  orderId: string;
  items: { name: string; quantity: number; price: number }[];
  total: number;
  paymentType: string;
}

export interface FiscalReceiptResult {
  success: boolean;
  receiptNumber?: string;
  error?: string;
}

@Injectable()
export class FiscalProviderService {
  async printReceipt(
    config: Record<string, unknown>,
    request: FiscalReceiptRequest,
  ): Promise<FiscalReceiptResult> {
    const address = config.address as string;
    const provider = (config.provider as string) ?? 'http';

    if (!address) {
      return { success: true, receiptNumber: `MOCK-${Date.now()}` };
    }

    try {
      const url =
        provider === 'nastoyashaya'
          ? `http://${address}/api/v2/execute`
          : `http://${address}/api/receipt`;

      const body =
        provider === 'nastoyashaya'
          ? {
              task: 'printReceipt',
              data: {
                items: request.items.map((i) => ({
                  name: i.name,
                  quantity: i.quantity,
                  price: i.price,
                })),
                total: request.total,
                paymentType: request.paymentType,
              },
            }
          : request;

      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10000),
      });

      if (!response.ok) {
        return { success: false, error: `Fiscal device error: ${response.status}` };
      }

      const data = (await response.json()) as { receiptNumber?: string; fiscalNumber?: string };
      return { success: true, receiptNumber: data.receiptNumber ?? data.fiscalNumber ?? `FR-${Date.now()}` };
    } catch (err) {
      return { success: false, error: String(err) };
    }
  }
}

@Injectable()
export class OplatiService {
  async createPayment(
    config: Record<string, unknown>,
    amount: number,
    orderId: string,
  ): Promise<{ qrCode?: string; paymentId?: string }> {
    const mode = (config.mode as string) ?? 'static';
    if (mode === 'mock') {
      return { qrCode: `oplati://pay?amount=${amount}&order=${orderId}`, paymentId: orderId };
    }
    return { qrCode: config.staticQr as string, paymentId: orderId };
  }
}

@Injectable()
export class SmsByService {
  async sendOtp(config: Record<string, unknown>, phone: string, code: string): Promise<boolean> {
    const token = config.token as string;
    const alphaName = config.alphaName as string;
    if (!token) return false;

    try {
      const response = await fetch('https://app.sms.by/api/v1/sendQuickSMS', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token,
          alpha_name_id: alphaName,
          phone,
          message: `Ваш код: ${code}`,
        }),
      });
      return response.ok;
    } catch {
      return false;
    }
  }
}

@Injectable()
export class OneCExportService {
  constructor(private prisma: PrismaService) {}

  async exportSales(organizationId: string, from: Date, to: Date, warehouseId?: string) {
    const orders = await this.prisma.order.findMany({
      where: {
        organizationId,
        status: 'PAID',
        paidAt: { gte: from, lte: to },
      },
      include: {
        items: true,
        outlet: { include: { warehouse: true } },
        payments: { include: { paymentType: true } },
      },
    });

    const filtered = warehouseId
      ? orders.filter((o) => o.outlet.warehouse?.id === warehouseId)
      : orders;

    return {
      period: { from, to },
      documentType: 'retail_sales_report',
      items: filtered.map((order) => ({
        date: order.paidAt,
        outlet: order.outlet.name,
        orderId: order.id,
        total: order.total,
        positions: order.items.map((i) => ({
          name: i.name,
          quantity: i.quantity,
          amount: i.total,
        })),
        payments: order.payments.map((p) => ({
          type: p.paymentType.name,
          amount: p.amount,
        })),
      })),
    };
  }
}

@Injectable()
export class IntegrationsService {
  constructor(
    private prisma: PrismaService,
    private fiscal: FiscalProviderService,
    private oplati: OplatiService,
    private sms: SmsByService,
    private oneC: OneCExportService,
    private jobs: JobsService,
    private cache: CacheService,
  ) {}

  async getConfigs(organizationId: string) {
    return this.prisma.integrationConfig.findMany({
      where: { organizationId },
    });
  }

  async upsertConfig(
    organizationId: string,
    provider: IntegrationProvider,
    config: Record<string, unknown>,
    isActive = true,
  ) {
    return this.prisma.integrationConfig.upsert({
      where: { organizationId_provider: { organizationId, provider } },
      create: { organizationId, provider, config: config as Prisma.InputJsonValue, isActive },
      update: { config: config as Prisma.InputJsonValue, isActive },
    });
  }

  async fiscalReceipt(organizationId: string, orderId: string, paymentId?: string) {
    const order = await this.prisma.order.findFirst({
      where: { id: orderId, organizationId, status: 'PAID' },
      include: {
        items: true,
        payments: { include: { paymentType: true }, orderBy: { createdAt: 'asc' } },
      },
    });
    if (!order) {
      throw new NotFoundException('Paid order not found');
    }

    const payment =
      (paymentId
        ? order.payments.find((p) => p.id === paymentId)
        : undefined) ?? order.payments[0];
    if (!payment) {
      throw new BadRequestException('Order has no payments');
    }

    const cfg = await this.prisma.integrationConfig.findUnique({
      where: {
        organizationId_provider: {
          organizationId,
          provider: 'FISCAL_NASTOYASHAYA',
        },
      },
    });

    const request: FiscalReceiptRequest = {
      orderId: order.id,
      items: order.items.map((item) => ({
        name: item.name,
        quantity: Number(item.quantity),
        price: Number(item.unitPrice),
      })),
      total: Number(order.total),
      paymentType: payment.paymentType.code,
    };

    const result = await this.fiscal.printReceipt(
      (cfg?.config as Record<string, unknown>) ?? {},
      request,
    );

    if (result.success && result.receiptNumber) {
      await this.prisma.payment.update({
        where: { id: payment.id },
        data: { fiscalReceipt: result.receiptNumber },
      });
    }

    return { ...result, paymentId: payment.id, orderId: order.id };
  }

  async createOplatiPayment(organizationId: string, orderId: string) {
    const order = await this.prisma.order.findFirst({
      where: {
        id: orderId,
        organizationId,
        status: { in: ['DRAFT', 'PENDING', 'IN_PROGRESS', 'READY'] },
      },
    });
    if (!order) throw new NotFoundException('Payable order not found');

    const amount = Number(order.total.sub(order.discountAmount));
    const cfg = await this.prisma.integrationConfig.findUnique({
      where: { organizationId_provider: { organizationId, provider: 'OPLATI' } },
    });
    return this.oplati.createPayment(
      (cfg?.config as Record<string, unknown>) ?? { mode: 'mock' },
      amount > 0 ? amount : Number(order.total),
      orderId,
    );
  }

  async sendSmsOtp(organizationId: string, phone: string) {
    const cfg = await this.prisma.integrationConfig.findUnique({
      where: { organizationId_provider: { organizationId, provider: 'SMS_BY' } },
    });
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    const config = (cfg?.config as Record<string, unknown>) ?? {};
    const token = (config.token as string) ?? '';
    const ttlSeconds = 300;
    const key = `otp:${organizationId}:${phone}`;

    if (token) {
      await this.jobs.enqueueSms({
        token,
        alphaName: (config.alphaName as string) ?? '',
        phone,
        message: `Ваш код: ${code}`,
      });
      await this.cache.set(key, { code, attempts: 0 }, ttlSeconds);
      return { sent: true, expiresIn: ttlSeconds };
    }

    // SMS not configured: never leak the code to the client in production.
    // In development we still store it so verification flow can be tested
    // via server logs; clients must call /integrations/sms/verify.
    if (process.env.NODE_ENV !== 'production') {
      // eslint-disable-next-line no-console
      console.log(`[dev otp] ${organizationId} ${phone}: ${code}`);
    }
    await this.cache.set(key, { code, attempts: 0 }, ttlSeconds);
    return { sent: false, reason: 'sms_not_configured', expiresIn: ttlSeconds };
  }

  async verifySmsOtp(organizationId: string, phone: string, code: string) {
    const key = `otp:${organizationId}:${phone}`;
    const entry = await this.cache.get<{ code: string; attempts: number }>(key);
    if (!entry) return { valid: false, reason: 'expired' };
    if (entry.attempts >= 5) {
      await this.cache.del(key);
      return { valid: false, reason: 'too_many_attempts' };
    }
    if (entry.code !== code) {
      await this.cache.set(key, { ...entry, attempts: entry.attempts + 1 }, 300);
      return { valid: false, reason: 'invalid' };
    }
    await this.cache.del(key);
    return { valid: true };
  }

  async exportOneC(
    organizationId: string,
    from: string,
    to: string,
    warehouseId?: string,
  ) {
    return this.oneC.exportSales(
      organizationId,
      new Date(from),
      new Date(to),
      warehouseId,
    );
  }
}
