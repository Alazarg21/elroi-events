import {
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service.js';
import { OrdersService } from './orders.service.js';

describe('OrdersService', () => {
  let ordersService: OrdersService;
  const tx = {
    event: {
      findUnique: vi.fn(),
    },
    ticketType: {
      findMany: vi.fn(),
    },
    $executeRaw: vi.fn(),
    order: {
      create: vi.fn(),
    },
  };
  const prisma = {
    $transaction: vi.fn(),
    order: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
    },
  };

  beforeEach(async () => {
    tx.event.findUnique.mockReset().mockResolvedValue({
      id: 'event-1',
      title: 'Concert',
      status: 'PUBLISHED',
      startsAt: new Date(Date.now() + 86_400_000),
      endsAt: new Date(Date.now() + 90_000_000),
      salesStartAt: null,
      salesEndAt: null,
    });
    tx.ticketType.findMany.mockReset().mockResolvedValue([
      {
        id: 'ticket-1',
        eventId: 'event-1',
        name: 'General',
        price: { toString: () => '12.34' },
        quantity: 100,
        reservedQuantity: 0,
        soldQuantity: 0,
        minPerOrder: 1,
        maxPerOrder: 10,
        salesStartAt: null,
        salesEndAt: null,
        status: 'ACTIVE',
      },
    ]);
    tx.$executeRaw.mockReset().mockResolvedValue(1);
    tx.order.create.mockReset().mockResolvedValue({ id: 'order-1' });
    prisma.$transaction.mockReset().mockImplementation((callback) =>
      callback(tx),
    );
    prisma.order.findMany.mockReset();
    prisma.order.findFirst.mockReset();

    const app: TestingModule = await Test.createTestingModule({
      providers: [
        OrdersService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    ordersService = app.get<OrdersService>(OrdersService);
  });

  const dto = {
    eventId: 'event-1',
    items: [{ ticketTypeId: 'ticket-1', quantity: 2 }],
  };

  it('calculates the order total from database prices and reserves inventory', async () => {
    await expect(
      ordersService.create('customer-1', dto),
    ).resolves.toEqual({ id: 'order-1' });

    expect(tx.$executeRaw).toHaveBeenCalledOnce();
    expect(tx.order.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          customerId: 'customer-1',
          eventId: 'event-1',
          status: 'PENDING_PAYMENT',
          subtotal: '24.68',
          totalAmount: '24.68',
          initialHoldExpiresAt: expect.any(Date),
          reservationExpiresAt: expect.any(Date),
          items: {
            create: [
              expect.objectContaining({
                ticketTypeId: 'ticket-1',
                quantity: 2,
                unitPrice: '12.34',
                lineTotal: '24.68',
              }),
            ],
          },
        }),
      }),
    );
  });

  it('does not create an order if conditional inventory reservation fails', async () => {
    tx.$executeRaw.mockResolvedValue(0);

    await expect(
      ordersService.create('customer-1', dto),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(tx.order.create).not.toHaveBeenCalled();
  });

  it('rejects orders for unpublished events', async () => {
    tx.event.findUnique.mockResolvedValue({
      id: 'event-1',
      status: 'DRAFT',
    });

    await expect(
      ordersService.create('customer-1', dto),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(tx.ticketType.findMany).not.toHaveBeenCalled();
  });

  it('scopes order lookup to the requesting customer', async () => {
    prisma.order.findFirst.mockResolvedValue(null);

    await expect(
      ordersService.findOne('order-1', 'customer-1'),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.order.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: 'order-1',
          customerId: 'customer-1',
        },
      }),
    );
  });
});
