import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service.js';
import { EventsService } from './events.service.js';

describe('EventsService venue ownership', () => {
  let eventsService: EventsService;
  const prisma = {
    organizer: {
      findFirst: vi.fn(),
    },
    category: {
      findUnique: vi.fn(),
    },
    venue: {
      findUnique: vi.fn(),
    },
    event: {
      create: vi.fn(),
      findUnique: vi.fn(),
      updateMany: vi.fn(),
    },
  };

  beforeEach(async () => {
    prisma.organizer.findFirst.mockReset().mockResolvedValue({
      id: 'organizer-1',
      name: 'Organizer One',
    });
    prisma.category.findUnique.mockReset().mockResolvedValue({
      id: 'category-1',
    });
    prisma.venue.findUnique.mockReset();
    prisma.event.create.mockReset().mockResolvedValue({ id: 'event-1' });
    prisma.event.findUnique.mockReset();
    prisma.event.updateMany.mockReset();

    const app: TestingModule = await Test.createTestingModule({
      providers: [
        EventsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    eventsService = app.get<EventsService>(EventsService);
  });

  const createEventDto = {
    title: 'Community Concert',
    organizerId: 'organizer-1',
    categoryId: 'category-1',
    venueId: 'venue-1',
    startsAt: '2027-01-02T18:00:00.000Z',
    endsAt: '2027-01-02T20:00:00.000Z',
  };

  it('rejects a venue owned by a different organizer', async () => {
    prisma.venue.findUnique.mockResolvedValue({
      id: 'venue-1',
      organizerId: 'organizer-2',
    });

    await expect(
      eventsService.create('user-1', createEventDto),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.event.create).not.toHaveBeenCalled();
  });

  it('allows a shared venue', async () => {
    prisma.venue.findUnique.mockResolvedValue({
      id: 'venue-1',
      organizerId: null,
    });

    await expect(
      eventsService.create('user-1', createEventDto),
    ).resolves.toMatchObject({
      message: 'Event draft created successfully.',
      event: { id: 'event-1' },
    });
    expect(prisma.event.create).toHaveBeenCalled();
  });

  it('creates a platform event without an organizer', async () => {
    const now = Date.now();
    const dto = {
      title: 'Platform Conference',
      categoryId: 'category-1',
      startsAt: new Date(now + 86_400_000).toISOString(),
      endsAt: new Date(now + 90_000_000).toISOString(),
    };

    await eventsService.createPlatformEvent('admin-1', dto);

    expect(prisma.event.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          title: 'Platform Conference',
          organizerId: null,
          createdById: 'admin-1',
          categoryId: 'category-1',
          status: 'DRAFT',
        }),
      }),
    );
  });

  it('submits a platform event for approval using a conditional update', async () => {
    prisma.event.findUnique
      .mockResolvedValueOnce({
        id: 'event-1',
        organizerId: null,
        createdById: 'admin-1',
        status: 'DRAFT',
      })
      .mockResolvedValueOnce({
        id: 'event-1',
        organizerId: null,
        status: 'PENDING_APPROVAL',
      });
    prisma.event.updateMany.mockResolvedValue({ count: 1 });

    const result = await eventsService.submitPlatformEvent(
      'event-1',
      'admin-1',
    );

    expect(prisma.event.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'event-1',
        organizerId: null,
        status: 'DRAFT',
      },
      data: expect.objectContaining({
        status: 'PENDING_APPROVAL',
        reviewedById: null,
        reviewedAt: null,
      }),
    });
    expect(result).toMatchObject({
      message: 'Platform event submitted for approval.',
      event: { status: 'PENDING_APPROVAL' },
    });
  });

  it('only allows the creator to submit a platform event', async () => {
    prisma.event.findUnique.mockResolvedValue({
      id: 'event-1',
      organizerId: null,
      createdById: 'another-admin',
      status: 'DRAFT',
    });

    await expect(
      eventsService.submitPlatformEvent('event-1', 'admin-1'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.event.updateMany).not.toHaveBeenCalled();
  });

  it('prevents a platform event creator from approving their event', async () => {
    prisma.event.findUnique.mockResolvedValue({
      id: 'event-1',
      organizerId: null,
      createdById: 'admin-1',
    });

    await expect(
      eventsService.approve('event-1', 'admin-1'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.event.updateMany).not.toHaveBeenCalled();
  });

  it('prevents a platform event creator from rejecting their event', async () => {
    prisma.event.findUnique.mockResolvedValue({
      id: 'event-1',
      organizerId: null,
      createdById: 'admin-1',
    });

    await expect(
      eventsService.reject('event-1', 'admin-1', 'Not suitable'),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.event.updateMany).not.toHaveBeenCalled();
  });

  it('publishes only approved platform events', async () => {
    prisma.event.findUnique
      .mockResolvedValueOnce({
        id: 'event-1',
        organizerId: null,
        status: 'APPROVED',
      })
      .mockResolvedValueOnce({
        id: 'event-1',
        organizerId: null,
        status: 'PUBLISHED',
      });
    prisma.event.updateMany.mockResolvedValue({ count: 1 });

    await expect(
      eventsService.publishPlatformEvent('event-1'),
    ).resolves.toMatchObject({
      message: 'Platform event published successfully.',
      event: { status: 'PUBLISHED' },
    });
    expect(prisma.event.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'event-1',
        organizerId: null,
        status: 'APPROVED',
      },
      data: { status: 'PUBLISHED' },
    });
  });
});

describe('EventsService public event discovery', () => {
  let eventsService: EventsService;

  const discoveryPrisma = {
    event: {
      findMany: vi.fn(),
      count: vi.fn(),
    },
  };

  beforeEach(async () => {
    discoveryPrisma.event.findMany.mockReset().mockResolvedValue([
      { id: 'published-event-1', title: 'Community Concert' },
    ]);
    discoveryPrisma.event.count.mockReset().mockResolvedValue(21);

    const app: TestingModule = await Test.createTestingModule({
      providers: [
        EventsService,
        { provide: PrismaService, useValue: discoveryPrisma },
      ],
    }).compile();

    eventsService = app.get<EventsService>(EventsService);
  });

  it('returns published events with default pagination', async () => {
    const result = await eventsService.findPublic();

    expect(discoveryPrisma.event.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { status: 'PUBLISHED' },
        skip: 0,
        take: 50,
        orderBy: [
          { startsAt: 'asc' },
          { createdAt: 'desc' },
        ],
      }),
    );

    expect(discoveryPrisma.event.count).toHaveBeenCalledWith({
      where: { status: 'PUBLISHED' },
    });

    expect(result).toMatchObject({
      events: [{ id: 'published-event-1' }],
      pagination: {
        page: 1,
        limit: 50,
        total: 21,
        totalPages: 1,
        hasNextPage: false,
        hasPreviousPage: false,
      },
    });
  });

  it('applies search, category, city, and date filters', async () => {
    await eventsService.findPublic({
      search: 'concert',
      categoryId: 'category-1',
      city: 'Addis Ababa',
      from: '2027-01-01T00:00:00.000Z',
      to: '2027-01-31T23:59:59.999Z',
      page: 2,
      limit: 10,
    });

    const call = discoveryPrisma.event.findMany.mock.calls[0][0];

    expect(call.where).toMatchObject({
      status: 'PUBLISHED',
      categoryId: 'category-1',
      OR: [
        {
          title: {
            contains: 'concert',
            mode: 'insensitive',
          },
        },
        {
          description: {
            contains: 'concert',
            mode: 'insensitive',
          },
        },
      ],
      venue: {
        is: {
          city: {
            contains: 'Addis Ababa',
            mode: 'insensitive',
          },
        },
      },
      startsAt: {
        gte: new Date('2027-01-01T00:00:00.000Z'),
        lte: new Date('2027-01-31T23:59:59.999Z'),
      },
    });

    expect(call.skip).toBe(10);
    expect(call.take).toBe(10);

    expect(discoveryPrisma.event.count).toHaveBeenCalledWith({
      where: call.where,
    });
  });

  it('sorts newest events first when requested', async () => {
    await eventsService.findPublic({ sort: 'newest' });

    expect(discoveryPrisma.event.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        orderBy: [{ createdAt: 'desc' }],
      }),
    );
  });

  it('rejects a date range where from is after to', async () => {
    await expect(
      eventsService.findPublic({
        from: '2027-02-01T00:00:00.000Z',
        to: '2027-01-01T00:00:00.000Z',
      }),
    ).rejects.toMatchObject({ status: 400 });

    expect(discoveryPrisma.event.findMany).not.toHaveBeenCalled();
    expect(discoveryPrisma.event.count).not.toHaveBeenCalled();
  });

  it('calculates pagination metadata correctly', async () => {
    discoveryPrisma.event.count.mockResolvedValue(25);

    const result = await eventsService.findPublic({
      page: 2,
      limit: 10,
    });

    expect(result.pagination).toEqual({
      page: 2,
      limit: 10,
      total: 25,
      totalPages: 3,
      hasNextPage: true,
      hasPreviousPage: true,
    });
  });
});
describe('EventsService public event date boundaries', () => {
  let eventsService: EventsService;

  const prisma = {
    event: {
      findMany: vi.fn(),
      count: vi.fn(),
    },
  };

  beforeEach(async () => {
    prisma.event.findMany.mockReset().mockResolvedValue([]);
    prisma.event.count.mockReset().mockResolvedValue(0);

    const app: TestingModule = await Test.createTestingModule({
      providers: [
        EventsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    eventsService = app.get<EventsService>(EventsService);
  });

  it('includes the entire final day for date-only filters', async () => {
    await eventsService.findPublic({
      from: '2027-01-01',
      to: '2027-01-31',
    });

    const call = prisma.event.findMany.mock.calls[0][0];

    expect(call.where.startsAt).toEqual({
      gte: new Date('2027-01-01'),
      lte: new Date('2027-01-31T23:59:59.999Z'),
    });
  });
});

describe('EventsService public event details', () => {
  let eventsService: EventsService;

  const detailPrisma = {
    event: {
      findFirst: vi.fn(),
    },
  };

  const publishedEvent = {
    id: 'event-1',
    title: 'Community Concert',
    slug: 'community-concert-a1234567',
    description: 'A live music event.',
    startsAt: new Date('2027-03-20T15:00:00.000Z'),
    endsAt: new Date('2027-03-20T18:00:00.000Z'),
    salesStartAt: null,
    salesEndAt: null,
    timezone: 'Africa/Addis_Ababa',
    createdAt: new Date('2026-12-01T10:00:00.000Z'),
    category: {
      id: 'category-1',
      name: 'Concerts',
      slug: 'concerts',
      description: 'Music events',
    },
    venue: null,
    organizer: {
      id: 'organizer-1',
      name: 'Community Organizer',
      slug: 'community-organizer',
      description: 'Event organizer',
    },
    ticketTypes: [
      {
        id: 'ticket-type-1',
        name: 'Regular',
        description: 'Regular admission',
        price: 600,
        quantity: 100,
        reservedQuantity: 10,
        soldQuantity: 20,
        minPerOrder: 1,
        maxPerOrder: 10,
        salesStartAt: null,
        salesEndAt: null,
      },
      {
        id: 'ticket-type-2',
        name: 'VIP',
        description: 'VIP admission',
        price: 1200,
        quantity: 30,
        reservedQuantity: 10,
        soldQuantity: 20,
        minPerOrder: 1,
        maxPerOrder: 5,
        salesStartAt: null,
        salesEndAt: null,
      },
    ],
  };

  beforeEach(async () => {
    detailPrisma.event.findFirst
      .mockReset()
      .mockResolvedValue(publishedEvent);

    const app: TestingModule = await Test.createTestingModule({
      providers: [
        EventsService,
        { provide: PrismaService, useValue: detailPrisma },
      ],
    }).compile();

    eventsService = app.get<EventsService>(EventsService);
  });

  it('retrieves a published event by ID', async () => {
    const result = await eventsService.findPublicDetails('event-1');

    expect(detailPrisma.event.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          status: 'PUBLISHED',
          OR: [
            { id: 'event-1' },
            { slug: 'event-1' },
          ],
        },
      }),
    );

    expect(result).toMatchObject({
      id: 'event-1',
      title: 'Community Concert',
      category: {
        name: 'Concerts',
      },
      organizer: {
        name: 'Community Organizer',
      },
    });
  });

  it('retrieves a published event by slug', async () => {
    await eventsService.findPublicDetails(
      'community-concert-a1234567',
    );

    expect(detailPrisma.event.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          status: 'PUBLISHED',
          OR: [
            { id: 'community-concert-a1234567' },
            { slug: 'community-concert-a1234567' },
          ],
        },
      }),
    );
  });

  it('calculates available ticket quantities', async () => {
    const result = await eventsService.findPublicDetails('event-1');

    expect(result.ticketTypes).toMatchObject([
      {
        id: 'ticket-type-1',
        name: 'Regular',
        availableQuantity: 70,
        isSoldOut: false,
        salesStatus: 'ON_SALE',
        isOnSale: true,
      },
      {
        id: 'ticket-type-2',
        name: 'VIP',
        availableQuantity: 0,
        isSoldOut: true,
        salesStatus: 'ON_SALE',
        isOnSale: false,
      },
    ]);
  });

  it('does not expose internal inventory counters', async () => {
    const result = await eventsService.findPublicDetails('event-1');

    expect(result.ticketTypes[0]).not.toHaveProperty('quantity');
    expect(result.ticketTypes[0]).not.toHaveProperty('reservedQuantity');
    expect(result.ticketTypes[0]).not.toHaveProperty('soldQuantity');
  });

  it('reports NOT_STARTED when the event sales window is in the future', async () => {
    detailPrisma.event.findFirst.mockResolvedValue({
      ...publishedEvent,
      salesStartAt: new Date(Date.now() + 60 * 60 * 1000),
    });

    const result = await eventsService.findPublicDetails('event-1');

    expect(result.ticketTypes[0]).toMatchObject({
      salesStatus: 'NOT_STARTED',
      isOnSale: false,
    });
  });

  it('reports ENDED when the event sales window has ended', async () => {
    detailPrisma.event.findFirst.mockResolvedValue({
      ...publishedEvent,
      salesEndAt: new Date(Date.now() - 60 * 1000),
    });

    const result = await eventsService.findPublicDetails('event-1');

    expect(result.ticketTypes[0]).toMatchObject({
      salesStatus: 'ENDED',
      isOnSale: false,
    });
  });
  it('does not return unpublished or nonexistent events', async () => {
    detailPrisma.event.findFirst.mockResolvedValue(null);

    await expect(
      eventsService.findPublicDetails('unpublished-event'),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

});
