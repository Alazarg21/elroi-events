import { UnauthorizedException } from '@nestjs/common';
import { ExecutionContext } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../../prisma/prisma.service.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';

describe('JwtAuthGuard', () => {
  let guard: JwtAuthGuard;
  const jwtService = {
    verifyAsync: vi.fn(),
  };
  const prisma = {
    session: {
      findUnique: vi.fn(),
    },
  };

  beforeEach(async () => {
    jwtService.verifyAsync.mockReset();
    prisma.session.findUnique.mockReset();

    const app: TestingModule = await Test.createTestingModule({
      providers: [
        JwtAuthGuard,
        { provide: JwtService, useValue: jwtService },
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    guard = app.get<JwtAuthGuard>(JwtAuthGuard);
  });

  function makeContext(request: {
    headers: { authorization?: string };
    user?: { id: string; roles: string[] };
  }): ExecutionContext {
    return {
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    } as ExecutionContext;
  }

  it('rejects requests without a bearer token', async () => {
    await expect(
      guard.canActivate(makeContext({ headers: {} })),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(jwtService.verifyAsync).not.toHaveBeenCalled();
  });

  it('accepts a valid token with an active session and populates the request user', async () => {
    jwtService.verifyAsync.mockResolvedValue({
      sub: 'user-1',
      sid: 'session-1',
    });
    prisma.session.findUnique.mockResolvedValue({
      id: 'session-1',
      userId: 'user-1',
      revokedAt: null,
      expiresAt: new Date(Date.now() + 60_000),
      user: {
        id: 'user-1',
        status: 'ACTIVE',
        roles: [{ role: 'CUSTOMER' }],
      },
    });
    const request = {
      headers: { authorization: 'Bearer access-token' },
    };

    await expect(guard.canActivate(makeContext(request))).resolves.toBe(true);
    expect(request.user).toEqual({
      id: 'user-1',
      roles: ['CUSTOMER'],
    });
  });

  it('rejects access tokens whose session has been revoked', async () => {
    jwtService.verifyAsync.mockResolvedValue({
      sub: 'user-1',
      sid: 'session-1',
    });
    prisma.session.findUnique.mockResolvedValue({
      id: 'session-1',
      userId: 'user-1',
      revokedAt: new Date(),
      expiresAt: new Date(Date.now() + 60_000),
      user: {
        id: 'user-1',
        status: 'ACTIVE',
        roles: [{ role: 'CUSTOMER' }],
      },
    });

    await expect(
      guard.canActivate(
        makeContext({
          headers: { authorization: 'Bearer access-token' },
        }),
      ),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});
