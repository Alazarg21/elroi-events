import {
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service.js';
import { ReceivingAccountsService } from './receiving-accounts.service.js';

describe('ReceivingAccountsService', () => {
  let receivingAccountsService: ReceivingAccountsService;
  const prisma = {
    organizer: {
      findUnique: vi.fn(),
    },
    organizerMember: {
      findFirst: vi.fn(),
    },
    event: {
      findFirst: vi.fn(),
    },
    receivingAccount: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
  };

  beforeEach(async () => {
    prisma.organizer.findUnique.mockReset().mockResolvedValue({
      id: 'organizer-1',
    });
    prisma.organizerMember.findFirst.mockReset().mockResolvedValue({
      id: 'membership-1',
    });
    prisma.event.findFirst.mockReset().mockResolvedValue({
      id: 'event-1',
      organizerId: 'organizer-1',
    });
    prisma.receivingAccount.findMany.mockReset().mockResolvedValue([]);
    prisma.receivingAccount.findFirst.mockReset();
    prisma.receivingAccount.create.mockReset().mockResolvedValue({
      id: 'account-1',
    });
    prisma.receivingAccount.update.mockReset().mockResolvedValue({
      id: 'account-1',
    });

    const app: TestingModule = await Test.createTestingModule({
      providers: [
        ReceivingAccountsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    receivingAccountsService = app.get<ReceivingAccountsService>(
      ReceivingAccountsService,
    );
  });

  it('creates organizer accounts only for active owners', async () => {
    await receivingAccountsService.createOrganizerAccount(
      'organizer-1',
      'owner-1',
      {
        provider: ' Bank ',
        accountHolderName: ' Elroi Events ',
        accountNumber: ' 123456 ',
        instructions: ' Pay here ',
      },
    );

    expect(prisma.organizerMember.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          organizerId: 'organizer-1',
          userId: 'owner-1',
          role: 'OWNER',
          status: 'ACTIVE',
        },
      }),
    );
    expect(prisma.receivingAccount.create).toHaveBeenCalledWith({
      data: {
        ownerType: 'ORGANIZER',
        organizerId: 'organizer-1',
        provider: 'Bank',
        accountHolderName: 'Elroi Events',
        accountNumber: '123456',
        instructions: 'Pay here',
      },
    });
  });

  it('denies account creation to non-owners', async () => {
    prisma.organizerMember.findFirst.mockResolvedValue(null);

    await expect(
      receivingAccountsService.createOrganizerAccount(
        'organizer-1',
        'manager-1',
        {
          provider: 'Bank',
          accountHolderName: 'Elroi Events',
          accountNumber: '123456',
        },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.receivingAccount.create).not.toHaveBeenCalled();
  });

  it('returns only active receiving accounts for the event organizer', async () => {
    await receivingAccountsService.findPublicForEvent('event-1');

    expect(prisma.receivingAccount.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          ownerType: 'ORGANIZER',
          organizerId: 'organizer-1',
          isActive: true,
        },
        select: expect.objectContaining({
          id: true,
          accountNumber: true,
        }),
      }),
    );
  });

  it('prevents editing account details after a payment is linked', async () => {
    prisma.receivingAccount.findFirst.mockResolvedValue({
      id: 'account-1',
      _count: { payments: 1 },
    });

    await expect(
      receivingAccountsService.updateOrganizerAccount(
        'organizer-1',
        'account-1',
        'owner-1',
        { accountNumber: '654321' },
      ),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(prisma.receivingAccount.update).not.toHaveBeenCalled();
  });

  it('allows deactivating an account after a payment is linked', async () => {
    prisma.receivingAccount.findFirst.mockResolvedValue({
      id: 'account-1',
      _count: { payments: 1 },
    });

    await receivingAccountsService.updateOrganizerAccount(
      'organizer-1',
      'account-1',
      'owner-1',
      { isActive: false },
    );

    expect(prisma.receivingAccount.update).toHaveBeenCalledWith({
      where: { id: 'account-1' },
      data: { isActive: false },
    });
  });

  it('denies platform admins access to organizer account listings without owner membership', async () => {
    prisma.organizerMember.findFirst.mockResolvedValue(null);

    await expect(
      receivingAccountsService.findOrganizerAccounts(
        'organizer-1',
        'platform-admin-1',
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(prisma.receivingAccount.findMany).not.toHaveBeenCalled();
  });

  it('denies non-owners updates to organizer accounts', async () => {
    prisma.organizerMember.findFirst.mockResolvedValue(null);

    await expect(
      receivingAccountsService.updateOrganizerAccount(
        'organizer-1',
        'account-1',
        'payment-verifier-1',
        { isActive: false },
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(prisma.receivingAccount.findFirst).not.toHaveBeenCalled();
    expect(prisma.receivingAccount.update).not.toHaveBeenCalled();
  });});
