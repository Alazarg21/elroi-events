import { createHash, createHmac } from 'node:crypto';
import { NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';

import { PrismaService } from '../prisma/prisma.service.js';
import { TicketsService } from './tickets.service.js';

describe('TicketsService', () => {
  const secret = 'ticket-qr-test-secret-that-is-at-least-forty-characters';
  const ticketId = 'ticket-123';
  const qrToken = createHmac('sha256', secret)
    .update(`elroi-ticket-qr:v1:${ticketId}`)
    .digest('base64url');
  const ticket = {
    id: ticketId,
    ticketCode: 'ELR-0123456789ABCDEF',
    qrTokenHash: createHash('sha256').update(qrToken).digest('hex'),
    status: 'ACTIVE',
    issuedAt: new Date('2026-01-01T10:00:00.000Z'),
    usedAt: null,
    eventId: 'event-1',
    event: {
      id: 'event-1',
      title: 'Test Event',
      startsAt: new Date('2026-02-01T10:00:00.000Z'),
      endsAt: new Date('2026-02-01T12:00:00.000Z'),
      timezone: 'UTC',
    },
    ticketType: {
      id: 'ticket-type-1',
      name: 'General',
      price: '25.00',
    },
    orderItem: {
      ticketName: 'General Admission',
    },
    order: {
      orderNumber: 'ORD-123',
      status: 'PAID',
    },
  };
  const prisma = {
    ticket: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
    },
  };
  let ticketsService: TicketsService;

  beforeEach(async () => {
    vi.stubEnv('TICKET_QR_SECRET', secret);
    prisma.ticket.findMany.mockReset().mockResolvedValue([ticket]);
    prisma.ticket.findFirst.mockReset().mockResolvedValue(ticket);

    const app: TestingModule = await Test.createTestingModule({
      providers: [
        TicketsService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    ticketsService = app.get<TicketsService>(TicketsService);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('returns only the customer tickets and verifies the QR token', async () => {
    const result = await ticketsService.findMine('customer-1');

    expect(prisma.ticket.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { order: { customerId: 'customer-1' } },
        take: 100,
      }),
    );
    expect(result).toMatchObject({
      total: 1,
      tickets: [
        {
          id: ticketId,
          isValid: true,
          qrToken,
          ticketName: 'General Admission',
        },
      ],
    });
  });

  it('omits QR credentials for a ticket that is no longer active', async () => {
    vi.unstubAllEnvs();
    prisma.ticket.findFirst.mockResolvedValue({
      ...ticket,
      status: 'USED',
      usedAt: new Date(),
    });

    const result = await ticketsService.findOne(ticketId, 'customer-1');

    expect(result).toMatchObject({
      status: 'USED',
      isValid: false,
      qrToken: null,
    });
  });

  it('fails closed when stored QR credentials do not match', async () => {
    prisma.ticket.findFirst.mockResolvedValue({
      ...ticket,
      qrTokenHash: '0'.repeat(64),
    });

    await expect(
      ticketsService.findOne(ticketId, 'customer-1'),
    ).rejects.toThrow('Ticket QR credentials could not be verified.');
  });

  it('does not disclose tickets that are not owned by the customer', async () => {
    prisma.ticket.findFirst.mockResolvedValue(null);

    await expect(
      ticketsService.findOne(ticketId, 'other-customer'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.ticket.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: ticketId,
          order: { customerId: 'other-customer' },
        },
      }),
    );
  });
});
