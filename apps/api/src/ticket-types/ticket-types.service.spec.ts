import { Test, TestingModule } from '@nestjs/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { PrismaService } from '../prisma/prisma.service.js';
import { TicketTypesService } from './ticket-types.service.js';

describe('TicketTypesService public ticket types', () => {
  let service: TicketTypesService;

  const prisma = {
    event: {
      findFirst: vi.fn(),
    },
    ticketType: {
      findMany: vi.fn(),
    },
  };

  const futureEvent = () => {
    const now = Date.now();

    return {
      id: 'event-1',
      startsAt: new Date(now + 7 * 24 * 60 * 60 * 1000),
      endsAt: new Date(now + 7 * 24 * 60 * 60 * 1000 + 3 * 60 * 60 * 1000),
      salesStartAt: null,
      salesEndAt: null,
    };
  };

  const regularTicket = () => ({
    id: 'ticket-1',
    eventId: 'event-1',
    name: 'Regular',
    description: 'Regular admission',
    price: '600.00',
    quantity: 100,
    reservedQuantity: 10,
    soldQuantity: 20,
    minPerOrder: 1,
    maxPerOrder: 10,
    salesStartAt: null,
    salesEndAt: null,
    status: 'ACTIVE',
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  beforeEach(async () => {
    vi.clearAllMocks();

    prisma.event.findFirst.mockResolvedValue(futureEvent());
    prisma.ticketType.findMany.mockResolvedValue([regularTicket()]);

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        TicketTypesService,
        {
          provide: PrismaService,
          useValue: prisma,
        },
      ],
    }).compile();

    service = module.get<TicketTypesService>(TicketTypesService);
  });

  it('returns available quantity and public sales information', async () => {
    const result = await service.findPublic('event-1');

    expect(result[0]).toMatchObject({
      id: 'ticket-1',
      name: 'Regular',
      availableQuantity: 70,
      isSoldOut: false,
      salesStatus: 'ON_SALE',
      isOnSale: true,
    });
  });

  it('does not expose internal inventory or database fields', async () => {
    const result = await service.findPublic('event-1');
    const ticket = result[0];

    expect(ticket).not.toHaveProperty('quantity');
    expect(ticket).not.toHaveProperty('reservedQuantity');
    expect(ticket).not.toHaveProperty('soldQuantity');
    expect(ticket).not.toHaveProperty('status');
    expect(ticket).not.toHaveProperty('createdAt');
    expect(ticket).not.toHaveProperty('updatedAt');
  });

  it('reports a ticket as sold out when no inventory remains', async () => {
    prisma.ticketType.findMany.mockResolvedValue([
      {
        ...regularTicket(),
        reservedQuantity: 40,
        soldQuantity: 60,
      },
    ]);

    const result = await service.findPublic('event-1');

    expect(result[0]).toMatchObject({
      availableQuantity: 0,
      isSoldOut: true,
      salesStatus: 'ON_SALE',
      isOnSale: false,
    });
  });

  it('reports NOT_STARTED when the event sales window is in the future', async () => {
    const event = Object.assign(futureEvent(), {
      salesStartAt: new Date(Date.now() + 60 * 60 * 1000),
    });
    prisma.event.findFirst.mockResolvedValue(event);

    const result = await service.findPublic('event-1');

    expect(result[0]).toMatchObject({
      salesStatus: 'NOT_STARTED',
      isOnSale: false,
    });
  });

  it('reports NOT_STARTED when the ticket sales window is in the future', async () => {
    prisma.ticketType.findMany.mockResolvedValue([
      {
        ...regularTicket(),
        salesStartAt: new Date(Date.now() + 60 * 60 * 1000),
      },
    ]);

    const result = await service.findPublic('event-1');

    expect(result[0]).toMatchObject({
      salesStatus: 'NOT_STARTED',
      isOnSale: false,
    });
  });

  it('reports ENDED when the event sales window has ended', async () => {
    const event = Object.assign(futureEvent(), {
      salesEndAt: new Date(Date.now() - 60 * 1000),
    });
    prisma.event.findFirst.mockResolvedValue(event);

    const result = await service.findPublic('event-1');

    expect(result[0]).toMatchObject({
      salesStatus: 'ENDED',
      isOnSale: false,
    });
  });

  it('reports ENDED when the ticket sales window has ended', async () => {
    prisma.ticketType.findMany.mockResolvedValue([
      {
        ...regularTicket(),
        salesEndAt: new Date(Date.now() - 60 * 1000),
      },
    ]);

    const result = await service.findPublic('event-1');

    expect(result[0]).toMatchObject({
      salesStatus: 'ENDED',
      isOnSale: false,
    });
  });

  it('does not return ticket types for unpublished or missing events', async () => {
    prisma.event.findFirst.mockResolvedValue(null);

    await expect(
      service.findPublic('event-1'),
    ).rejects.toThrow('Published event not found.');

    expect(prisma.ticketType.findMany).not.toHaveBeenCalled();
  });
});
