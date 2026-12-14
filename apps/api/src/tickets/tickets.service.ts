import {
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';

import { PrismaService } from '../prisma/prisma.service.js';

const QR_TOKEN_PREFIX = 'elroi-ticket-qr:v1:';

@Injectable()
export class TicketsService {
  constructor(private readonly prisma: PrismaService) {}

  private createCustomerTicketResponse(ticket: {
    id: string;
    ticketCode: string;
    qrTokenHash: string;
    status: string;
    issuedAt: Date;
    usedAt: Date | null;
    eventId: string;
    event: {
      id: string;
      title: string;
      startsAt: Date;
      endsAt: Date;
      timezone: string;
    };
    ticketType: {
      id: string;
      name: string;
      price: unknown;
    };
    orderItem: {
      ticketName: string;
    };
    order: {
      orderNumber: string;
      status: string;
    };
  }) {
    const isValid =
      ticket.status === 'ACTIVE' && ticket.order.status === 'PAID';

    let qrToken: string | null = null;

    if (isValid) {
      const secret = process.env.TICKET_QR_SECRET;

      if (!secret || secret.length < 40) {
        throw new InternalServerErrorException(
          'Ticket QR validation is not configured.',
        );
      }

      qrToken = createHmac('sha256', secret)
        .update(`${QR_TOKEN_PREFIX}${ticket.id}`)
        .digest('base64url');

      const generatedHash = createHash('sha256')
        .update(qrToken)
        .digest('hex');

      if (
        !/^[a-f0-9]{64}$/i.test(ticket.qrTokenHash) ||
        !timingSafeEqual(
          Buffer.from(generatedHash, 'hex'),
          Buffer.from(ticket.qrTokenHash, 'hex'),
        )
      ) {
        throw new InternalServerErrorException(
          'Ticket QR credentials could not be verified.',
        );
      }
    }

    return {
      id: ticket.id,
      ticketCode: ticket.ticketCode,
      status: ticket.status,
      issuedAt: ticket.issuedAt,
      usedAt: ticket.usedAt,
      isValid,
      qrToken,
      event: ticket.event,
      ticketType: ticket.ticketType,
      ticketName: ticket.orderItem.ticketName,
      order: ticket.order,
    };
  }

  async findMine(customerId: string) {
    const tickets = await this.prisma.ticket.findMany({
      where: {
        order: {
          customerId,
        },
      },
      orderBy: {
        issuedAt: 'desc',
      },
      take: 100,
      select: {
        id: true,
        ticketCode: true,
        qrTokenHash: true,
        status: true,
        issuedAt: true,
        usedAt: true,
        eventId: true,
        event: {
          select: {
            id: true,
            title: true,
            startsAt: true,
            endsAt: true,
            timezone: true,
          },
        },
        ticketType: {
          select: {
            id: true,
            name: true,
            price: true,
          },
        },
        orderItem: {
          select: {
            ticketName: true,
          },
        },
        order: {
          select: {
            orderNumber: true,
            status: true,
          },
        },
      },
    });

    return {
      tickets: tickets.map((ticket) =>
        this.createCustomerTicketResponse(ticket),
      ),
      total: tickets.length,
    };
  }

  async findOne(ticketId: string, customerId: string) {
    const ticket = await this.prisma.ticket.findFirst({
      where: {
        id: ticketId,
        order: {
          customerId,
        },
      },
      select: {
        id: true,
        ticketCode: true,
        qrTokenHash: true,
        status: true,
        issuedAt: true,
        usedAt: true,
        eventId: true,
        event: {
          select: {
            id: true,
            title: true,
            startsAt: true,
            endsAt: true,
            timezone: true,
          },
        },
        ticketType: {
          select: {
            id: true,
            name: true,
            price: true,
          },
        },
        orderItem: {
          select: {
            ticketName: true,
          },
        },
        order: {
          select: {
            orderNumber: true,
            status: true,
          },
        },
      },
    });

    if (!ticket) {
      throw new NotFoundException('Ticket not found.');
    }

    return this.createCustomerTicketResponse(ticket);
  }
}
