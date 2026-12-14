import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { createHash, timingSafeEqual } from 'node:crypto';

import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class CheckInsService {
  constructor(private readonly prisma: PrismaService) {}

  async findAuthorizedEvents(userId: string) {
    return this.prisma.event.findMany({
      where: {
        OR: [
          {
            organizer: {
              is: {
                status: 'VERIFIED',
                members: {
                  some: {
                    userId,
                    status: 'ACTIVE',
                    role: {
                      in: ['OWNER', 'MANAGER'],
                    },
                  },
                },
              },
            },
          },
          {
            staff: {
              some: {
                userId,
                active: true,
                role: {
                  in: ['CHECK_IN_STAFF', 'EVENT_MANAGER'],
                },
              },
            },
          },
        ],
      },
      select: {
        id: true,
        title: true,
        startsAt: true,
        endsAt: true,
        timezone: true,
        venue: {
          select: {
            name: true,
            city: true,
          },
        },
        organizer: {
          select: {
            name: true,
          },
        },
      },
      orderBy: {
        startsAt: 'asc',
      },
    });
  }
  async scan(userId: string, eventId: string, qrToken: string) {
    if (
      typeof eventId !== 'string' ||
      eventId.trim().length === 0 ||
      typeof qrToken !== 'string' ||
      !/^[A-Za-z0-9_-]{43}$/.test(qrToken)
    ) {
      throw new BadRequestException('A valid event ID and QR token are required.');
    }

    const tokenHash = createHash('sha256')
      .update(qrToken)
      .digest('hex');

    return this.prisma.$transaction(async (tx) => {
      const user = await tx.user.findUnique({
        where: { id: userId },
        select: { id: true, status: true },
      });

      if (!user || user.status !== 'ACTIVE') {
        throw new ForbiddenException('Your account is not permitted to check in tickets.');
      }

      const ticket = await tx.ticket.findUnique({
        where: { qrTokenHash: tokenHash },
        select: {
          id: true,
          ticketCode: true,
          qrTokenHash: true,
          status: true,
          usedAt: true,
          eventId: true,
          event: {
            select: {
              id: true,
              title: true,
              organizerId: true,
            },
          },
          order: {
            select: {
              status: true,
              customer: {
                select: {
                  firstName: true,
                  lastName: true,
                },
              },
            },
          },
          ticketType: {
            select: {
              name: true,
            },
          },
        },
      });

      if (!ticket) {
        throw new BadRequestException('Invalid QR code.');
      }

      const suppliedHash = Buffer.from(tokenHash, 'hex');
      const storedHash = Buffer.from(ticket.qrTokenHash, 'hex');

      if (
        storedHash.length !== suppliedHash.length ||
        !timingSafeEqual(suppliedHash, storedHash)
      ) {
        throw new BadRequestException('Invalid QR code.');
      }

      if (ticket.eventId !== eventId || ticket.event.id !== eventId) {
        throw new BadRequestException('This ticket belongs to a different event.');
      }

      // Event-specific staff can check in tickets for their assigned event.
      const eventStaff = await tx.eventStaff.findFirst({
        where: {
          eventId,
          userId,
          active: true,
          role: {
            in: ['CHECK_IN_STAFF', 'EVENT_MANAGER'],
          },
        },
        select: { id: true },
      });

      // Organizer owners and managers can check in tickets for their own events.
      // Payment verifiers are deliberately excluded.
      let organizerMember = null;

      if (!eventStaff && ticket.event.organizerId) {
        organizerMember = await tx.organizerMember.findFirst({
          where: {
            organizerId: ticket.event.organizerId,
            userId,
            status: 'ACTIVE',
            role: {
              in: ['OWNER', 'MANAGER'],
            },
          },
          select: { id: true },
        });
      }

      if (!eventStaff && !organizerMember) {
        throw new ForbiddenException(
          'You are not authorized to check in tickets for this event.',
        );
      }

      if (ticket.order.status !== 'PAID') {
        throw new ConflictException('This ticket does not have a paid order.');
      }

      if (ticket.status !== 'ACTIVE' || ticket.usedAt !== null) {
        throw new ConflictException('This ticket has already been used or is no longer valid.');
      }

      const checkedAt = new Date();

      // Conditional update prevents two scanners from using the same ticket.
      const updateResult = await tx.ticket.updateMany({
        where: {
          id: ticket.id,
          status: 'ACTIVE',
          usedAt: null,
        },
        data: {
          status: 'USED',
          usedAt: checkedAt,
        },
      });

      if (updateResult.count !== 1) {
        throw new ConflictException('This ticket has already been checked in.');
      }

      // The unique ticketId constraint also prevents duplicate check-in records.
      await tx.checkIn.create({
        data: {
          ticketId: ticket.id,
          eventId: ticket.eventId,
          checkedById: userId,
          checkedAt,
        },
      });

      return {
        success: true,
        message: 'Ticket checked in successfully.',
        checkIn: {
          ticketCode: ticket.ticketCode,
          event: ticket.event.title,
          ticketType: ticket.ticketType.name,
          attendee: [
            ticket.order.customer.firstName,
            ticket.order.customer.lastName,
          ]
            .filter(Boolean)
            .join(' '),
          checkedAt,
        },
      };
    });
  }
}
