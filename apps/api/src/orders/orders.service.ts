import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomBytes } from 'node:crypto';

import { PrismaService } from '../prisma/prisma.service.js';
import { CreateOrderDto } from './dto/create-order.dto.js';

const INITIAL_HOLD_MINUTES = 30;

function decimalToCents(value: { toString(): string }): bigint {
  const parts = value.toString().split('.');
  const whole = parts[0] ?? '0';
  const fraction = (parts[1] ?? '').padEnd(2, '0').slice(0, 2);

  return BigInt(whole) * 100n + BigInt(fraction);
}

function centsToDecimalString(cents: bigint): string {
  const whole = cents / 100n;
  const fraction = (cents % 100n).toString().padStart(2, '0');

  return `${whole}.${fraction}`;
}

function createOrderNumber(): string {
  const timestamp = Date.now().toString(36).toUpperCase();
  const random = randomBytes(5).toString('hex').toUpperCase();

  return `ELR-${timestamp}-${random}`;
}

@Injectable()
export class OrdersService {
  constructor(private readonly prisma: PrismaService) {}

  async create(customerId: string, dto: CreateOrderDto) {
    const now = new Date();

    const initialHoldExpiresAt = new Date(
      now.getTime() + INITIAL_HOLD_MINUTES * 60 * 1000,
    );

    return this.prisma.$transaction(async (tx) => {
      const event = await tx.event.findUnique({
        where: { id: dto.eventId },
        select: {
          id: true,
          title: true,
          status: true,
          startsAt: true,
          endsAt: true,
          salesStartAt: true,
          salesEndAt: true,
        },
      });

      if (!event || event.status !== 'PUBLISHED') {
        throw new NotFoundException('Published event not found.');
      }

      if (event.startsAt <= now || event.endsAt <= now) {
        throw new BadRequestException(
          'Tickets cannot be ordered for an event that has already started or ended.',
        );
      }

      if (event.salesStartAt && now < event.salesStartAt) {
        throw new BadRequestException(
          'Ticket sales have not started for this event.',
        );
      }

      if (event.salesEndAt && now >= event.salesEndAt) {
        throw new BadRequestException(
          'Ticket sales have ended for this event.',
        );
      }

      const requestedItems = [...dto.items].sort((a, b) =>
        a.ticketTypeId.localeCompare(b.ticketTypeId),
      );

      const ticketTypeIds = requestedItems.map(
        (item) => item.ticketTypeId,
      );

      const ticketTypes = await tx.ticketType.findMany({
        where: {
          id: { in: ticketTypeIds },
          eventId: event.id,
        },
        select: {
          id: true,
          eventId: true,
          name: true,
          price: true,
          quantity: true,
          reservedQuantity: true,
          soldQuantity: true,
          minPerOrder: true,
          maxPerOrder: true,
          salesStartAt: true,
          salesEndAt: true,
          status: true,
        },
      });

      if (ticketTypes.length !== requestedItems.length) {
        throw new BadRequestException(
          'One or more selected ticket types do not belong to this event.',
        );
      }

      const ticketTypeMap = new Map(
        ticketTypes.map((ticketType) => [
          ticketType.id,
          ticketType,
        ]),
      );

      let subtotalCents = 0n;

      const orderItems = requestedItems.map((item) => {
        const ticketType = ticketTypeMap.get(item.ticketTypeId);

        if (!ticketType) {
          throw new BadRequestException(
            'A selected ticket type is invalid.',
          );
        }

        if (ticketType.status !== 'ACTIVE') {
          throw new BadRequestException(
            `${ticketType.name} is not currently available.`,
          );
        }

        if (item.quantity < ticketType.minPerOrder) {
          throw new BadRequestException(
            `${ticketType.name} requires at least ${ticketType.minPerOrder} ticket(s) per order.`,
          );
        }

        if (item.quantity > ticketType.maxPerOrder) {
          throw new BadRequestException(
            `${ticketType.name} allows at most ${ticketType.maxPerOrder} ticket(s) per order.`,
          );
        }

        if (
          ticketType.salesStartAt &&
          now < ticketType.salesStartAt
        ) {
          throw new BadRequestException(
            `${ticketType.name} sales have not started.`,
          );
        }

        if (
          ticketType.salesEndAt &&
          now >= ticketType.salesEndAt
        ) {
          throw new BadRequestException(
            `${ticketType.name} sales have ended.`,
          );
        }

        const unitPriceCents = decimalToCents(ticketType.price);
        const lineTotalCents =
          unitPriceCents * BigInt(item.quantity);

        subtotalCents += lineTotalCents;

        return {
          ticketTypeId: ticketType.id,
          ticketName: ticketType.name,
          quantity: item.quantity,
          unitPrice: centsToDecimalString(unitPriceCents),
          lineTotal: centsToDecimalString(lineTotalCents),
        };
      });

      for (const item of orderItems) {
        const reserved = await tx.$executeRaw`
          UPDATE "TicketType"
          SET
            "reservedQuantity" = "reservedQuantity" + ${item.quantity},
            "updatedAt" = ${now}
          WHERE
            "id" = ${item.ticketTypeId}
            AND "eventId" = ${event.id}
            AND "status" = 'ACTIVE'
            AND (
              "quantity" - "reservedQuantity" - "soldQuantity"
            ) >= ${item.quantity}
            AND (
              "salesStartAt" IS NULL
              OR "salesStartAt" <= ${now}
            )
            AND (
              "salesEndAt" IS NULL
              OR "salesEndAt" > ${now}
            )
        `;

        if (reserved !== 1) {
          throw new ConflictException(
            'One or more ticket types no longer have enough available tickets. Please refresh and try again.',
          );
        }
      }

      const subtotal = centsToDecimalString(subtotalCents);

      return tx.order.create({
        data: {
          orderNumber: createOrderNumber(),
          customerId,
          eventId: event.id,
          status: 'PENDING_PAYMENT',
          currency: 'ETB',
          subtotal,
          totalAmount: subtotal,
          initialHoldExpiresAt,
          reservationExpiresAt: initialHoldExpiresAt,
          items: {
            create: orderItems,
          },
        },
        include: {
          event: {
            select: {
              id: true,
              title: true,
              startsAt: true,
              endsAt: true,
              timezone: true,
            },
          },
          items: true,
        },
      });
    });
  }

  async findMine(customerId: string) {
    return this.prisma.order.findMany({
      where: { customerId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: {
        event: {
          select: {
            id: true,
            title: true,
            startsAt: true,
            endsAt: true,
            timezone: true,
          },
        },
        items: true,
      },
    });
  }

  async findOne(orderId: string, customerId: string) {
    const order = await this.prisma.order.findFirst({
      where: {
        id: orderId,
        customerId,
      },
      include: {
        event: {
          select: {
            id: true,
            title: true,
            startsAt: true,
            endsAt: true,
            timezone: true,
          },
        },
        items: true,
      },
    });

    if (!order) {
      throw new NotFoundException('Order not found.');
    }

    return order;
  }
}
