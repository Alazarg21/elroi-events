import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';

import { PrismaService } from '../prisma/prisma.service.js';
import { EventStaffService } from './event-staff.service.js';

describe('EventStaffService', () => {
  const tx = {
    eventStaff: {
      create: vi.fn(),
      findMany: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    auditLog: {
      create: vi.fn(),
    },
  };
  const prisma = {
    event: {
      findUnique: vi.fn(),
    },
    organizer: {
      findFirst: vi.fn(),
    },
    user: {
      findUnique: vi.fn(),
    },
    $transaction: vi.fn(),
  };
  let eventStaffService: EventStaffService;

  beforeEach(async () => {
    prisma.event.findUnique.mockReset().mockResolvedValue({
      id: 'event-1',
      title: 'Test Event',
      organizerId: 'organizer-1',
    });
    prisma.organizer.findFirst.mockReset().mockResolvedValue({
      id: 'organizer-1',
    });
    prisma.user.findUnique.mockReset().mockResolvedValue({
      id: 'staff-user-1',
      status: 'ACTIVE',
    });
    tx.eventStaff.create.mockReset().mockResolvedValue({
      id: 'staff-1',
      eventId: 'event-1',
      userId: 'staff-user-1',
      role: 'CHECK_IN_STAFF',
      active: true,
    });
    tx.eventStaff.findMany.mockReset().mockResolvedValue([]);
    tx.eventStaff.findFirst.mockReset().mockResolvedValue({
      id: 'staff-1',
      eventId: 'event-1',
      userId: 'staff-user-1',
      role: 'CHECK_IN_STAFF',
      active: true,
      user: {
        id: 'staff-user-1',
        firstName: 'Staff',
        lastName: 'User',
        email: null,
        phone: null,
        status: 'ACTIVE',
      },
    });
    tx.eventStaff.update.mockReset().mockResolvedValue({
      id: 'staff-1',
      eventId: 'event-1',
      userId: 'staff-user-1',
      role: 'EVENT_MANAGER',
      active: false,
    });
    tx.eventStaff.delete.mockReset().mockResolvedValue({});
    tx.auditLog.create.mockReset().mockResolvedValue({});
    prisma.$transaction.mockReset().mockImplementation((callback) =>
      callback(tx),
    );

    const app: TestingModule = await Test.createTestingModule({
      providers: [
        EventStaffService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    eventStaffService = app.get<EventStaffService>(EventStaffService);
  });

  it('creates staff only for an active user and verified organizer event', async () => {
    await eventStaffService.create('event-1', 'owner-1', {
      userId: 'staff-user-1',
      role: 'CHECK_IN_STAFF',
    });

    expect(prisma.organizer.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: 'organizer-1',
          status: 'VERIFIED',
          members: expect.objectContaining({
            some: expect.objectContaining({
              userId: 'owner-1',
              status: 'ACTIVE',
              role: { in: ['OWNER', 'MANAGER'] },
            }),
          }),
        }),
      }),
    );
    expect(tx.eventStaff.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          eventId: 'event-1',
          userId: 'staff-user-1',
          role: 'CHECK_IN_STAFF',
          active: true,
        },
      }),
    );
    expect(tx.auditLog.create).toHaveBeenCalledWith({
      data: {
        action: 'STAFF_ASSIGNED',
        actorId: 'owner-1',
        eventId: 'event-1',
        targetUserId: 'staff-user-1',
        metadata: {
          after: {
            role: 'CHECK_IN_STAFF',
            active: true,
          },
        },
      },
    });
  });

  it('rejects assignments to inactive users', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'staff-user-1',
      status: 'SUSPENDED',
    });

    await expect(
      eventStaffService.create('event-1', 'owner-1', {
        userId: 'staff-user-1',
        role: 'EVENT_MANAGER',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.eventStaff.create).not.toHaveBeenCalled();
  });

  it('maps duplicate assignments to a conflict', async () => {
    tx.eventStaff.create.mockRejectedValue({ code: 'P2002' });

    await expect(
      eventStaffService.create('event-1', 'owner-1', {
        userId: 'staff-user-1',
        role: 'EVENT_MANAGER',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('does not update a staff assignment belonging to another event', async () => {
    tx.eventStaff.findFirst.mockResolvedValue(null);

    await expect(
      eventStaffService.update('event-1', 'staff-from-other-event', 'owner-1', {
        active: false,
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(tx.eventStaff.findFirst).toHaveBeenCalledWith({
      where: { id: 'staff-from-other-event', eventId: 'event-1' },
      include: {
        user: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
            phone: true,
            status: true,
          },
        },
      },
    });
    expect(tx.eventStaff.update).not.toHaveBeenCalled();
  });

  it('requires at least one update field', async () => {
    await expect(
      eventStaffService.update('event-1', 'staff-1', 'owner-1', {}),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(tx.eventStaff.findFirst).not.toHaveBeenCalled();
  });

  it('audits only fields that actually change during an update', async () => {
    tx.eventStaff.update.mockResolvedValue({
      id: 'staff-1',
      eventId: 'event-1',
      userId: 'staff-user-1',
      role: 'EVENT_MANAGER',
      active: false,
    });

    await eventStaffService.update('event-1', 'staff-1', 'owner-1', {
      role: 'EVENT_MANAGER',
      active: false,
    });

    expect(tx.auditLog.create).toHaveBeenCalledTimes(2);
    expect(tx.auditLog.create).toHaveBeenNthCalledWith(1, {
      data: {
        action: 'STAFF_ROLE_UPDATED',
        actorId: 'owner-1',
        eventId: 'event-1',
        targetUserId: 'staff-user-1',
        metadata: {
          before: { role: 'CHECK_IN_STAFF' },
          after: { role: 'EVENT_MANAGER' },
        },
      },
    });
    expect(tx.auditLog.create).toHaveBeenNthCalledWith(2, {
      data: {
        action: 'STAFF_DEACTIVATED',
        actorId: 'owner-1',
        eventId: 'event-1',
        targetUserId: 'staff-user-1',
        metadata: {
          before: { active: true },
          after: { active: false },
        },
      },
    });
  });

  it('deletes the assignment and audits removal in one transaction', async () => {
    await eventStaffService.remove('event-1', 'staff-1', 'owner-1');

    expect(tx.eventStaff.delete).toHaveBeenCalledWith({
      where: { id: 'staff-1' },
    });
    expect(tx.auditLog.create).toHaveBeenCalledWith({
      data: {
        action: 'STAFF_REMOVED',
        actorId: 'owner-1',
        eventId: 'event-1',
        targetUserId: 'staff-user-1',
        metadata: {
          before: {
            role: 'CHECK_IN_STAFF',
            active: true,
          },
        },
      },
    });
  });
});
