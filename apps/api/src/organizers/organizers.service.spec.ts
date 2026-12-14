
import {
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service.js';
import { OrganizersService } from './organizers.service.js';

describe('OrganizersService', () => {
  let organizersService: OrganizersService;

  const prisma = {
    $transaction: vi.fn(),
    organizer: {
      create: vi.fn(),
      findMany: vi.fn(),
      findUnique: vi.fn(),
      updateMany: vi.fn(),
    },
    organizerMember: {
      findFirst: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    user: {
      findUnique: vi.fn(),
    },
    event: {
      count: vi.fn(),
    },
    ticketType: {
      aggregate: vi.fn(),
    },
    order: {
      aggregate: vi.fn(),
    },
  };

  beforeEach(async () => {
    prisma.$transaction.mockReset().mockImplementation((callback) =>
      callback(prisma),
    );

    prisma.organizer.create.mockReset().mockResolvedValue({
      id: 'organizer-1',
      name: 'Elan Events',
      slug: 'elan-events-12345678',
      members: [],
    });

    prisma.organizer.findMany.mockReset();
    prisma.organizer.findUnique.mockReset();
    prisma.organizer.updateMany.mockReset();

    prisma.organizerMember.findFirst.mockReset();
    prisma.organizerMember.findMany.mockReset();
    prisma.organizerMember.create.mockReset();
    prisma.organizerMember.update.mockReset();
    prisma.user.findUnique.mockReset();
    prisma.event.count.mockReset().mockResolvedValue(0);
    prisma.ticketType.aggregate.mockReset().mockResolvedValue({
      _sum: { soldQuantity: 0 },
    });
    prisma.order.aggregate.mockReset().mockResolvedValue({
      _sum: { totalAmount: 0 },
    });

    const app: TestingModule = await Test.createTestingModule({
      providers: [
        OrganizersService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    organizersService = app.get<OrganizersService>(OrganizersService);
  });

  it('creates a pending organizer and assigns its creator as owner', async () => {
    await organizersService.create('user-1', {
      name: '  Ãƒâ€°lan Events  ',
      description: '  Community events  ',
      email: ' CONTACT@EXAMPLE.COM ',
      phone: ' 0912345678 ',
    });

    expect(prisma.$transaction).toHaveBeenCalledOnce();
    expect(prisma.organizer.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          name: 'Ãƒâ€°lan Events',
          slug: expect.stringMatching(/^[a-z0-9-]+-[0-9a-f]{8}$/),
          description: 'Community events',
          email: 'contact@example.com',
          phone: '0912345678',
          status: 'PENDING',
          members: {
            create: {
              userId: 'user-1',
              role: 'OWNER',
              status: 'ACTIVE',
            },
          },
        }),
      }),
    );
  });

  it('denies organizer details to users who are neither active members nor admins', async () => {
    prisma.organizer.findUnique.mockResolvedValue({
      id: 'organizer-1',
      members: [{ userId: 'another-user', status: 'ACTIVE' }],
    });

    await expect(
      organizersService.findOne('organizer-1', 'user-1', ['CUSTOMER']),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects approval when the organizer is not in a reviewable state', async () => {
    prisma.organizer.updateMany.mockResolvedValue({ count: 0 });
    prisma.organizer.findUnique.mockResolvedValue({
      id: 'organizer-1',
      status: 'VERIFIED',
    });

    await expect(
      organizersService.approve('organizer-1', 'admin-1'),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('denies dashboard access to users without an active membership', async () => {
    prisma.organizer.findUnique.mockResolvedValue({
      id: 'organizer-1',
      name: 'Elan Events',
      status: 'VERIFIED',
      members: [],
    });

    await expect(
      organizersService.getDashboard('organizer-1', 'user-1'),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(prisma.event.count).not.toHaveBeenCalled();
  });

  it('denies dashboard access to organizers that are not verified', async () => {
    prisma.organizer.findUnique.mockResolvedValue({
      id: 'organizer-1',
      name: 'Elan Events',
      status: 'PENDING',
      members: [{ role: 'OWNER' }],
    });

    await expect(
      organizersService.getDashboard('organizer-1', 'user-1'),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('allows managers to view event statistics but not financial figures', async () => {
    prisma.organizer.findUnique.mockResolvedValue({
      id: 'organizer-1',
      name: 'Elan Events',
      status: 'VERIFIED',
      members: [{ role: 'MANAGER' }],
    });

    prisma.event.count
      .mockResolvedValueOnce(5)
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(2)
      .mockResolvedValueOnce(0);

    prisma.ticketType.aggregate.mockResolvedValue({
      _sum: { soldQuantity: 120 },
    });

    const result = await organizersService.getDashboard(
      'organizer-1',
      'manager-1',
    );

    expect(result.permissions).toEqual({
      role: 'MANAGER',
      canManageEvents: true,
      canViewFinancials: false,
    });

    expect(result.statistics.totalEvents).toBe(5);
    expect(result.statistics.ticketsSold).toBe(120);
    expect(result.statistics.confirmedRevenue).toBeNull();

    expect(prisma.order.aggregate).not.toHaveBeenCalled();
  });

  it('allows owners to view event statistics and confirmed paid revenue', async () => {
    prisma.organizer.findUnique.mockResolvedValue({
      id: 'organizer-1',
      name: 'Elan Events',
      status: 'VERIFIED',
      members: [{ role: 'OWNER' }],
    });

    prisma.event.count
      .mockResolvedValueOnce(5)
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(2)
      .mockResolvedValueOnce(0);

    prisma.ticketType.aggregate.mockResolvedValue({
      _sum: { soldQuantity: 120 },
    });

    prisma.order.aggregate.mockResolvedValue({
      _sum: { totalAmount: 25000 },
    });

    const result = await organizersService.getDashboard(
      'organizer-1',
      'owner-1',
    );

    expect(result.permissions).toEqual({
      role: 'OWNER',
      canManageEvents: true,
      canViewFinancials: true,
    });

    expect(result.statistics.ticketsSold).toBe(120);
    expect(result.statistics.confirmedRevenue).toBe(25000);
    expect(result.statistics.currency).toBe('ETB');

    expect(prisma.order.aggregate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          status: 'PAID',
          event: { organizerId: 'organizer-1' },
        },
      }),
    );
  });

  it('denies team listing to users who are not active owners', async () => {
    prisma.organizer.findUnique.mockResolvedValue({
      id: 'organizer-1',
    });
    prisma.organizerMember.findFirst.mockResolvedValue(null);

    await expect(
      organizersService.findOrganizerMembers(
        'organizer-1',
        'manager-1',
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(prisma.organizerMember.findMany).not.toHaveBeenCalled();
  });

  it('allows an active owner to list organizer team members', async () => {
    prisma.organizer.findUnique.mockResolvedValue({
      id: 'organizer-1',
    });
    prisma.organizerMember.findFirst.mockResolvedValue({
      id: 'owner-membership-1',
    });
    prisma.organizerMember.findMany.mockResolvedValue([
      {
        id: 'member-1',
        role: 'MANAGER',
        status: 'ACTIVE',
        user: {
          id: 'user-2',
          email: 'manager@example.com',
          firstName: 'Team',
          lastName: 'Manager',
        },
      },
    ]);

    const result = await organizersService.findOrganizerMembers(
      'organizer-1',
      'owner-1',
    );

    expect(result).toHaveLength(1);
    expect(prisma.organizerMember.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { organizerId: 'organizer-1' },
      }),
    );
  });

  it('adds an existing active user to the organizer team', async () => {
    prisma.organizer.findUnique.mockResolvedValue({
      id: 'organizer-1',
    });
    prisma.organizerMember.findFirst
      .mockResolvedValueOnce({ id: 'owner-membership-1' })
      .mockResolvedValueOnce(null);

    prisma.user.findUnique.mockResolvedValue({
      id: 'user-2',
      email: 'manager@example.com',
      firstName: 'Team',
      lastName: 'Manager',
      status: 'ACTIVE',
    });

    prisma.organizerMember.create.mockResolvedValue({
      id: 'member-1',
      role: 'MANAGER',
      status: 'ACTIVE',
    });

    await organizersService.addOrganizerMember(
      'organizer-1',
      'owner-1',
      {
        email: ' MANAGER@EXAMPLE.COM ',
        role: 'MANAGER',
      },
    );

    expect(prisma.user.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { email: 'manager@example.com' },
      }),
    );

    expect(prisma.organizerMember.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          organizerId: 'organizer-1',
          userId: 'user-2',
          role: 'MANAGER',
          status: 'ACTIVE',
        },
      }),
    );
  });

  it('prevents adding a user who is already an active team member', async () => {
    prisma.organizer.findUnique.mockResolvedValue({
      id: 'organizer-1',
    });
    prisma.organizerMember.findFirst
      .mockResolvedValueOnce({ id: 'owner-membership-1' })
      .mockResolvedValueOnce({
        id: 'existing-member-1',
        role: 'MANAGER',
        status: 'ACTIVE',
      });

    prisma.user.findUnique.mockResolvedValue({
      id: 'user-2',
      email: 'manager@example.com',
      firstName: 'Team',
      lastName: 'Manager',
      status: 'ACTIVE',
    });

    await expect(
      organizersService.addOrganizerMember(
        'organizer-1',
        'owner-1',
        {
          email: 'manager@example.com',
          role: 'PAYMENT_VERIFIER',
        },
      ),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(prisma.organizerMember.create).not.toHaveBeenCalled();
  });

  it('allows an owner to change a team member role', async () => {
    prisma.organizer.findUnique.mockResolvedValue({
      id: 'organizer-1',
    });
    prisma.organizerMember.findFirst
      .mockResolvedValueOnce({ id: 'owner-membership-1' })
      .mockResolvedValueOnce({
        id: 'member-1',
        userId: 'user-2',
        role: 'MANAGER',
      });

    prisma.organizerMember.update.mockResolvedValue({
      id: 'member-1',
      role: 'PAYMENT_VERIFIER',
      status: 'ACTIVE',
    });

    await organizersService.updateOrganizerMemberRole(
      'organizer-1',
      'member-1',
      'owner-1',
      { role: 'PAYMENT_VERIFIER' },
    );

    expect(prisma.organizerMember.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'member-1' },
        data: { role: 'PAYMENT_VERIFIER' },
      }),
    );
  });

  it('prevents an owner from deactivating another OWNER membership', async () => {
    prisma.organizer.findUnique.mockResolvedValue({
      id: 'organizer-1',
    });
    prisma.organizerMember.findFirst
      .mockResolvedValueOnce({ id: 'owner-membership-1' })
      .mockResolvedValueOnce({
        id: 'another-owner-membership',
        userId: 'user-3',
        role: 'OWNER',
        status: 'ACTIVE',
      });

    await expect(
      organizersService.deactivateOrganizerMember(
        'organizer-1',
        'another-owner-membership',
        'owner-1',
      ),
    ).rejects.toBeInstanceOf(ForbiddenException);

    expect(prisma.organizerMember.update).not.toHaveBeenCalled();
  });

  it('deactivates a regular team member by suspending their membership', async () => {
    prisma.organizer.findUnique.mockResolvedValue({
      id: 'organizer-1',
    });
    prisma.organizerMember.findFirst
      .mockResolvedValueOnce({ id: 'owner-membership-1' })
      .mockResolvedValueOnce({
        id: 'member-1',
        userId: 'user-2',
        role: 'MANAGER',
        status: 'ACTIVE',
      });

    prisma.organizerMember.update.mockResolvedValue({
      id: 'member-1',
      role: 'MANAGER',
      status: 'SUSPENDED',
    });

    await organizersService.deactivateOrganizerMember(
      'organizer-1',
      'member-1',
      'owner-1',
    );

    expect(prisma.organizerMember.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'member-1' },
        data: { status: 'SUSPENDED' },
      }),
    );
  });});
