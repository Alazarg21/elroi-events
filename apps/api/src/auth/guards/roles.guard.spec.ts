import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Test, TestingModule } from '@nestjs/testing';
import { RolesGuard } from './roles.guard.js';

describe('RolesGuard', () => {
  let guard: RolesGuard;
  const reflector = {
    getAllAndOverride: vi.fn(),
  };

  beforeEach(async () => {
    reflector.getAllAndOverride.mockReset();

    const app: TestingModule = await Test.createTestingModule({
      providers: [
        RolesGuard,
        { provide: Reflector, useValue: reflector },
      ],
    }).compile();

    guard = app.get<RolesGuard>(RolesGuard);
  });

  function makeContext(request: {
    user?: { id: string; roles: string[] };
  }): ExecutionContext {
    return {
      getHandler: () => vi.fn(),
      getClass: () => class TestController {},
      switchToHttp: () => ({
        getRequest: () => request,
      }),
    } as ExecutionContext;
  }

  it('allows routes without required roles', () => {
    reflector.getAllAndOverride.mockReturnValue(undefined);

    expect(guard.canActivate(makeContext({}))).toBe(true);
  });

  it('allows users with any required role', () => {
    reflector.getAllAndOverride.mockReturnValue(['ADMIN', 'EVENT_MODERATOR']);

    expect(
      guard.canActivate(
        makeContext({ user: { id: 'user-1', roles: ['EVENT_MODERATOR'] } }),
      ),
    ).toBe(true);
  });

  it('forbids users without a required role', () => {
    reflector.getAllAndOverride.mockReturnValue(['ADMIN']);

    expect(() =>
      guard.canActivate(
        makeContext({ user: { id: 'user-1', roles: ['CUSTOMER'] } }),
      ),
    ).toThrow(ForbiddenException);
  });
});
