import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { RegisterDto, LoginDto } from '@cade/shared';
import { MODULE_KEYS } from '@cade/shared';
import { bootstrapNewOrganization, ensurePermissions } from '@cade/db';

@Injectable()
export class AuthService {
  constructor(
    private prisma: PrismaService,
    private jwt: JwtService,
    private config: ConfigService,
  ) {}

  private slugify(name: string): string {
    return name
      .toLowerCase()
      .replace(/[^a-zа-яё0-9]+/gi, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 50) + '-' + randomBytes(3).toString('hex');
  }

  async register(dto: RegisterDto) {
    await ensurePermissions(this.prisma);

    const slug = this.slugify(dto.organizationName);
    const existing = await this.prisma.organization.findUnique({ where: { slug } });
    if (existing) {
      throw new ConflictException('Organization slug already exists');
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const permissions = await this.prisma.permission.findMany();

    const org = await this.prisma.organization.create({
      data: {
        name: dto.organizationName,
        slug,
        email: dto.email,
        currency: 'BYN',
        timezone: 'Europe/Minsk',
        subscription: {
          create: {
            plan: 'TRIAL',
            status: 'TRIAL',
            trialEndsAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
          },
        },
        modules: {
          create: MODULE_KEYS.map((moduleKey) => ({ moduleKey, enabled: true })),
        },
        roles: {
          create: {
            name: 'Владелец',
            slug: 'owner',
            isSystem: true,
            permissions: {
              create: permissions.map((p) => ({ permissionId: p.id })),
            },
          },
        },
        paymentTypes: {
          create: [
            { name: 'Наличные', code: 'cash', isCash: true },
            { name: 'Карта', code: 'card', isCash: false },
            { name: 'Оплати', code: 'oplati', isCash: false },
          ],
        },
        financeAccounts: {
          create: [
            { name: 'Касса', type: 'CASH', isDefault: true },
          ],
        },
        financeCategories: {
          create: [
            { name: 'Выручка', kind: 'INCOME', isSystem: true },
            { name: 'Закупка товаров', kind: 'EXPENSE', isSystem: true },
            { name: 'Аренда', kind: 'EXPENSE', isSystem: true },
            { name: 'Зарплата', kind: 'EXPENSE', isSystem: true },
          ],
        },
      },
      include: { roles: true },
    });

    await bootstrapNewOrganization(this.prisma, org.id, dto.organizationName);

    const ownerRole = org.roles[0];

    const user = await this.prisma.user.create({
      data: {
        organizationId: org.id,
        email: dto.email,
        passwordHash,
        firstName: dto.firstName,
        lastName: dto.lastName,
        isOwner: true,
        roles: { create: [{ roleId: ownerRole.id }] },
      },
    });

    return this.issueTokens(user.id, user.email, org.id);
  }

  async login(dto: LoginDto) {
    let orgId: string | undefined;

    if (dto.organizationSlug) {
      const org = await this.prisma.organization.findUnique({
        where: { slug: dto.organizationSlug },
      });
      if (!org) throw new BadRequestException('Organization not found');
      orgId = org.id;
    } else {
      const matches = await this.prisma.user.findMany({
        where: { email: dto.email, isActive: true },
      });
      if (matches.length > 1) {
        throw new BadRequestException('Укажите код организации — несколько заведений с этим email');
      }
    }

    const user = await this.prisma.user.findFirst({
      where: {
        email: dto.email,
        ...(orgId ? { organizationId: orgId } : {}),
        isActive: true,
      },
    });

    if (!user) throw new UnauthorizedException('Invalid credentials');

    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) throw new UnauthorizedException('Invalid credentials');

    return this.issueTokens(user.id, user.email, user.organizationId);
  }

  async refresh(refreshToken: string) {
    const stored = await this.prisma.refreshToken.findUnique({
      where: { token: refreshToken },
      include: { user: true },
    });

    if (!stored || stored.expiresAt < new Date()) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    await this.prisma.refreshToken.delete({ where: { id: stored.id } });

    return this.issueTokens(
      stored.user.id,
      stored.user.email,
      stored.user.organizationId,
    );
  }

  private async issueTokens(userId: string, email: string, organizationId: string) {
    const payload = { sub: userId, email, organizationId };

    const accessToken = this.jwt.sign(payload, {
      secret: this.config.getOrThrow<string>('JWT_SECRET'),
      expiresIn: this.config.get('JWT_EXPIRES_IN', '15m'),
    });

    const refreshToken = randomBytes(48).toString('hex');
    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 7);

    await this.prisma.refreshToken.create({
      data: { userId, token: refreshToken, expiresAt },
    });

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        organization: { include: { subscription: true } },
        roles: { include: { role: true } },
      },
    });

    return {
      accessToken,
      refreshToken,
      user: {
        id: user!.id,
        email: user!.email,
        firstName: user!.firstName,
        lastName: user!.lastName,
        organization: {
          id: user!.organization.id,
          name: user!.organization.name,
          slug: user!.organization.slug,
          subscription: user!.organization.subscription,
        },
        roles: user!.roles.map((r) => r.role.slug),
      },
    };
  }
}
