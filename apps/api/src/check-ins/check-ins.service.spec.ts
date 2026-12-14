import { Test, TestingModule } from '@nestjs/testing';

import { PrismaService } from '../prisma/prisma.service.js';
import { CheckInsService } from './check-ins.service.js';

describe('CheckInsService authorized events', () => {
  const prisma = {
    event: {
      findMany: vi.fn(),
    },
  };

  let service: CheckInsService;

  beforeEach(async () => {
    prisma.event.findMany.mockReset().mockResolvedValue([]);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CheckInsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<CheckInsService>(CheckInsService);
  });

  it('returns events authorized through organizer ownership or management', async () => {
    await service.findAuthorizedEvents('user-1');

    expect(prisma.event.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          OR: expect.arrayContaining([
            {
              organizer: {
                is: {
                  status: 'VERIFIED',
                  members: {
                    some: {
                      userId: 'user-1',
                      status: 'ACTIVE',
                      role: { in: ['OWNER', 'MANAGER'] },
                    },
                  },
                },
              },
            },
            expect.any(Object),
          ]),
        },
      }),
    );
  });

  it('includes active event staff and excludes payment verifier roles', async () => {
    await service.findAuthorizedEvents('staff-1');

    const query = prisma.event.findMany.mock.calls[0][0];

    expect(query.where.OR).toContainEqual({
      staff: {
        some: {
          userId: 'staff-1',
          active: true,
          role: { in: ['CHECK_IN_STAFF', 'EVENT_MANAGER'] },
        },
      },
    });

    expect(JSON.stringify(query.where)).not.toContain('PAYMENT_VERIFIER');
  });

  it('returns only the event details needed by the scanner', async () => {
    const events = [
      {
        id: 'event-1',
        title: 'Test Concert',
        startsAt: new Date('2026-12-20T15:00:00.000Z'),
        endsAt: new Date('2026-12-20T20:00:00.000Z'),
        timezone: 'Africa/Addis_Ababa',
        venue: { name: 'Main Hall', city: 'Addis Ababa' },
        organizer: { name: 'Test Organizer' },
      },
    ];

    prisma.event.findMany.mockResolvedValue(events);

    await expect(service.findAuthorizedEvents('user-1')).resolves.toEqual(events);

    expect(prisma.event.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: { startsAt: 'asc' },
        select: expect.objectContaining({
          id: true,
          title: true,
          startsAt: true,
          endsAt: true,
          timezone: true,
          venue: { select: { name: true, city: true } },
          organizer: { select: { name: true } },
        }),
      }),
    );
  });
});
