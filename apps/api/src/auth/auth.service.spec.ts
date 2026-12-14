import { EmailService } from '../email/email.service.js';
import {
  BadRequestException,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import * as argon2 from 'argon2';
import { createHash } from 'node:crypto';
import { AuthService } from './auth.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

describe('AuthService', () => {
  let authService: AuthService;
  const jwtService = {
    signAsync: vi.fn(),
    verifyAsync: vi.fn(),
  };
  const prisma = {
    user: {
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    session: {
      create: vi.fn(),
      update: vi.fn(),
      findUnique: vi.fn(),
      updateMany: vi.fn(),
    },
  };

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  beforeEach(async () => {
    prisma.user.findUnique.mockReset().mockResolvedValue(null);
    prisma.user.findFirst.mockReset();
    prisma.user.update.mockReset().mockResolvedValue({});
    prisma.user.create.mockReset().mockResolvedValue({
      id: 'user-1',
      email: 'person@example.com',
      phone: null,
      firstName: 'Hana',
      lastName: null,
      language: 'EN',
      status: 'ACTIVE',
      roles: [{ role: 'CUSTOMER' }],
      createdAt: new Date(),
    });
    prisma.session.create.mockReset().mockResolvedValue({});
    prisma.session.findUnique.mockReset();
    prisma.session.updateMany.mockReset();
    jwtService.signAsync
      .mockReset()
      .mockResolvedValueOnce('access-token')
      .mockResolvedValueOnce('refresh-token');
    jwtService.verifyAsync.mockReset();

    const app: TestingModule = await Test.createTestingModule({
  providers: [
    AuthService,
    { provide: PrismaService, useValue: prisma },
    { provide: JwtService, useValue: jwtService },
    {
      provide: EmailService,
      useValue: {
        sendPasswordResetEmail: vi.fn().mockResolvedValue(true),
      },
    },
  ],
}).compile();

    authService = app.get<AuthService>(AuthService);
  });

  it('creates a customer and omits the password hash from the response', async () => {
    const result = await authService.register({
      email: ' PERSON@EXAMPLE.COM ',
      firstName: 'Hana',
      password: 'secure-password',
    });

    expect(prisma.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          email: 'person@example.com',
          language: 'EN',
          roles: { create: { role: 'CUSTOMER' } },
          passwordHash: expect.any(String),
        }),
      }),
    );
    expect(result.user).not.toHaveProperty('passwordHash');
  });

  it('requires an email address or phone number', async () => {
    await expect(
      authService.register({
        firstName: 'Hana',
        password: 'secure-password',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects an existing email address', async () => {
    prisma.user.findUnique.mockResolvedValueOnce({ id: 'existing-user' });

    await expect(
      authService.register({
        email: 'person@example.com',
        firstName: 'Hana',
        password: 'secure-password',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('maps a unique-constraint race to a conflict response', async () => {
    prisma.user.create.mockRejectedValue(
      Object.assign(new Error('Unique constraint failed'), {
        code: 'P2002',
      }),
    );

    await expect(
      authService.register({
        email: 'person@example.com',
        firstName: 'Hana',
        password: 'secure-password',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('creates a session with a hashed refresh token after successful login', async () => {
    vi.stubEnv('JWT_REFRESH_SECRET', 'test-refresh-secret');
    const passwordHash = await argon2.hash('secure-password');
    prisma.user.findFirst.mockResolvedValue({
      id: 'user-1',
      email: 'person@example.com',
      phone: null,
      passwordHash,
      firstName: 'Hana',
      lastName: null,
      language: 'EN',
      status: 'ACTIVE',
      roles: [{ role: 'CUSTOMER' }],
    });

    const result = await authService.login({
      email: ' PERSON@EXAMPLE.COM ',
      password: 'secure-password',
    });

    expect(prisma.user.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { email: 'person@example.com' } }),
    );
    expect(result).toMatchObject({
      accessToken: 'access-token',
      refreshToken: 'refresh-token',
      tokenType: 'Bearer',
      expiresIn: 900,
    });
    expect(prisma.session.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          userId: 'user-1',
          refreshTokenHash: createHash('sha256')
            .update('refresh-token')
            .digest('hex'),
          expiresAt: expect.any(Date),
        }),
      }),
    );
  });

  it('rejects login when the password is invalid', async () => {
    prisma.user.findFirst.mockResolvedValue({
      id: 'user-1',
      email: 'person@example.com',
      phone: null,
      passwordHash: await argon2.hash('different-password'),
      firstName: 'Hana',
      lastName: null,
      language: 'EN',
      status: 'ACTIVE',
      roles: [{ role: 'CUSTOMER' }],
    });

    await expect(
      authService.login({
        email: 'person@example.com',
        password: 'secure-password',
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(prisma.session.create).not.toHaveBeenCalled();
  });

  it('requires exactly one login identifier', async () => {
    await expect(
      authService.login({ password: 'secure-password' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      authService.login({
        email: 'person@example.com',
        phone: '0912345678',
        password: 'secure-password',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rotates a valid refresh token atomically', async () => {
    vi.stubEnv('JWT_REFRESH_SECRET', 'test-refresh-secret');
    const oldToken = 'valid-refresh-token';
    const oldHash = createHash('sha256').update(oldToken).digest('hex');

    jwtService.verifyAsync.mockResolvedValue({
      sub: 'user-1',
      sid: 'session-1',
      type: 'refresh',
    });
    jwtService.signAsync
      .mockReset()
      .mockResolvedValueOnce('new-access-token')
      .mockResolvedValueOnce('new-refresh-token');
    prisma.session.findUnique.mockResolvedValue({
      id: 'session-1',
      userId: 'user-1',
      refreshTokenHash: oldHash,
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
      user: {
        id: 'user-1',
        status: 'ACTIVE',
        roles: [{ role: 'CUSTOMER' }],
      },
    });
    prisma.session.updateMany.mockResolvedValue({ count: 1 });

    const result = await authService.refresh(oldToken);

    expect(result).toMatchObject({
      accessToken: 'new-access-token',
      refreshToken: 'new-refresh-token',
    });
    expect(prisma.session.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: 'session-1',
          refreshTokenHash: oldHash,
        }),
        data: expect.objectContaining({
          refreshTokenHash: createHash('sha256')
            .update('new-refresh-token')
            .digest('hex'),
        }),
      }),
    );
  });

  it('rejects a refresh request that loses the atomic rotation race', async () => {
    vi.stubEnv('JWT_REFRESH_SECRET', 'test-refresh-secret');
    const token = 'valid-refresh-token';
    prisma.session.findUnique.mockResolvedValue({
      id: 'session-1',
      userId: 'user-1',
      refreshTokenHash: createHash('sha256').update(token).digest('hex'),
      expiresAt: new Date(Date.now() + 60_000),
      revokedAt: null,
      user: {
        id: 'user-1',
        status: 'ACTIVE',
        roles: [{ role: 'CUSTOMER' }],
      },
    });
    jwtService.verifyAsync.mockResolvedValue({
      sub: 'user-1',
      sid: 'session-1',
      type: 'refresh',
    });
    prisma.session.updateMany.mockResolvedValue({ count: 0 });

    await expect(authService.refresh(token)).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('revokes an active session only when its refresh token hash matches', async () => {
    vi.stubEnv('JWT_REFRESH_SECRET', 'test-refresh-secret');
    jwtService.verifyAsync.mockResolvedValue({
      sub: 'user-1',
      sid: 'session-1',
      type: 'refresh',
    });
    prisma.session.updateMany.mockResolvedValue({ count: 1 });

    await expect(
      authService.logout('valid-refresh-token'),
    ).resolves.toEqual({ message: 'Logout successful.' });
    expect(prisma.session.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: 'session-1',
          userId: 'user-1',
          refreshTokenHash: createHash('sha256')
            .update('valid-refresh-token')
            .digest('hex'),
          revokedAt: null,
          expiresAt: { gt: expect.any(Date) },
        }),
        data: expect.objectContaining({ revokedAt: expect.any(Date) }),
      }),
    );
  });

  it('rejects invalid and already-revoked logout tokens', async () => {
    vi.stubEnv('JWT_REFRESH_SECRET', 'test-refresh-secret');
    jwtService.verifyAsync.mockRejectedValue(new Error('invalid token'));

    await expect(authService.logout('invalid-token')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(prisma.session.updateMany).not.toHaveBeenCalled();

    jwtService.verifyAsync.mockResolvedValue({
      sub: 'user-1',
      sid: 'session-1',
      type: 'refresh',
    });
    prisma.session.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      authService.logout('valid-refresh-token'),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('surfaces logout database errors', async () => {
    vi.stubEnv('JWT_REFRESH_SECRET', 'test-refresh-secret');
    jwtService.verifyAsync.mockResolvedValue({
      sub: 'user-1',
      sid: 'session-1',
      type: 'refresh',
    });
    prisma.session.updateMany.mockRejectedValue(
      new Error('database unavailable'),
    );

    await expect(authService.logout('valid-refresh-token')).rejects.toThrow(
      'database unavailable',
    );
  });

  it('returns the active user profile without a password hash', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      email: 'person@example.com',
      phone: null,
      firstName: 'Hana',
      lastName: null,
      language: 'EN',
      status: 'ACTIVE',
      roles: [{ role: 'CUSTOMER' }],
      createdAt: new Date(),
    });

    const result = await authService.getProfile('user-1');

    expect(result.user).not.toHaveProperty('passwordHash');
    expect(prisma.user.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'user-1' },
        select: expect.not.objectContaining({ passwordHash: true }),
      }),
    );
  });

  it('rejects profiles for missing or inactive users', async () => {
    prisma.user.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce({
      id: 'user-1',
      status: 'SUSPENDED',
    });

    await expect(authService.getProfile('missing-user')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    await expect(authService.getProfile('user-1')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('updates allowed profile fields and returns the refreshed profile', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      email: 'person@example.com',
      phone: null,
      firstName: 'Alazar',
      lastName: 'Goitom',
      language: 'AM',
      status: 'ACTIVE',
      roles: [{ role: 'CUSTOMER' }],
      organizerMemberships: [],
      createdAt: new Date(),
    });

    const result = await authService.updateProfile('user-1', {
      firstName: ' Alazar ',
      lastName: ' Goitom ',
      language: 'AM',
    });

    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: {
        firstName: 'Alazar',
        lastName: 'Goitom',
        language: 'AM',
      },
    });
    expect(result.user.firstName).toBe('Alazar');
    expect(result.user.roles).toEqual(['CUSTOMER']);
  });

  it('normalizes a phone number before checking and saving it', async () => {
    prisma.user.findUnique
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({
        id: 'user-1',
        email: 'person@example.com',
        phone: '+251911123456',
        firstName: 'Hana',
        lastName: null,
        language: 'EN',
        status: 'ACTIVE',
        roles: [{ role: 'CUSTOMER' }],
        organizerMemberships: [],
        createdAt: new Date(),
      });

    await authService.updateProfile('user-1', {
      phone: '+251 911 123 456',
    });

    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { phone: '+251911123456' },
      select: { id: true },
    });
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: { phone: '+251911123456' },
    });
  });

  it('rejects a phone number already used by another account', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'another-user',
    });

    await expect(
      authService.updateProfile('user-1', {
        phone: '+251911123456',
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('allows clearing the optional phone and last name fields', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      email: 'person@example.com',
      phone: null,
      firstName: 'Hana',
      lastName: null,
      language: 'EN',
      status: 'ACTIVE',
      roles: [{ role: 'CUSTOMER' }],
      organizerMemberships: [],
      createdAt: new Date(),
    });

    await authService.updateProfile('user-1', {
      phone: null,
      lastName: null,
    });

    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: {
        phone: null,
        lastName: null,
      },
    });
  });

  it('rejects empty updates and ignores protected account fields', async () => {
    await expect(
      authService.updateProfile('user-1', {}),
    ).rejects.toBeInstanceOf(BadRequestException);

    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      email: 'person@example.com',
      phone: null,
      firstName: 'Hana',
      lastName: null,
      language: 'EN',
      status: 'ACTIVE',
      roles: [{ role: 'CUSTOMER' }],
      organizerMemberships: [],
      createdAt: new Date(),
    });

    await authService.updateProfile(
      'user-1',
      {
        firstName: 'Hana New',
        email: 'attacker@example.com',
        status: 'SUSPENDED',
        roles: ['SUPER_ADMIN'],
        passwordHash: 'attacker-hash',
      } as any,
    );

    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: { firstName: 'Hana New' },
    });
  });});
