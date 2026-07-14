import { WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import { JwtService } from '@nestjs/jwt';
import { Logger } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { PrismaService } from '../prisma/prisma.service';

const allowedOrigins = (process.env.CORS_ORIGIN ?? 'http://localhost:3000')
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);

@WebSocketGateway({
  cors: { origin: allowedOrigins, credentials: true },
  namespace: '/realtime',
})
export class RealtimeGateway {
  private readonly logger = new Logger(RealtimeGateway.name);

  @WebSocketServer()
  server!: Server;

  constructor(
    private jwt: JwtService,
    private prisma: PrismaService,
  ) {}

  emitOrderUpdate(outletId: string, order: unknown) {
    this.server?.to(`outlet:${outletId}`).emit('order:updated', order);
  }

  emitDeliveryUpdate(outletId: string, delivery: unknown) {
    this.server?.to(`outlet:${outletId}`).emit('delivery:updated', delivery);
  }

  emitKitchenUpdate(outletId: string, item: unknown) {
    this.server?.to(`outlet:${outletId}`).emit('kitchen:updated', item);
  }

  async handleConnection(client: Socket) {
    const token =
      (client.handshake.auth?.token as string | undefined) ??
      (client.handshake.query.token as string | undefined);

    if (!token) {
      this.logger.warn(`Rejected socket ${client.id}: no token`);
      client.disconnect(true);
      return;
    }

    try {
      const payload = this.jwt.verify(token, {
        secret: process.env.JWT_SECRET,
      }) as { organizationId?: string };

      if (!payload.organizationId) {
        client.disconnect(true);
        return;
      }

      const requestedOutlet = client.handshake.query.outletId as string | undefined;
      if (!requestedOutlet) {
        client.disconnect(true);
        return;
      }

      const outlet = await this.prisma.outlet.findFirst({
        where: { id: requestedOutlet, organizationId: payload.organizationId },
        select: { id: true },
      });
      if (!outlet) {
        this.logger.warn(`Rejected socket ${client.id}: outlet not in org`);
        client.disconnect(true);
        return;
      }

      client.data.organizationId = payload.organizationId;
      client.join(`outlet:${requestedOutlet}`);
    } catch {
      this.logger.warn(`Rejected socket ${client.id}: invalid token`);
      client.disconnect(true);
    }
  }
}
