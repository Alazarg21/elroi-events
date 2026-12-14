import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class EventAuditService {
  constructor(private readonly prisma: PrismaService) {}

  async findAll(
    eventId: string,
    actorId: string,
    limitInput?: string,
    cursor?: string,
  ) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: {
        id: true,
        organizerId: true,
      },
    });

    if (!event) {
      throw new NotFoundException('Event not found.');
    }

    if (!event.organizerId) {
      throw new ForbiddenException(
        'Platform-owned events cannot be accessed through organizer audit history.',
      );
    }

    const organizer = await this.prisma.organizer.findFirst({
      where: {
        id: event.organizerId,
        status: 'VERIFIED',
        members: {
          some: {
            userId: actorId,
            status: 'ACTIVE',
            role: {
              in: ['OWNER', 'MANAGER'],
            },
          },
        },
      },
      select: { id: true },
    });

    if (!organizer) {
      throw new ForbiddenException(
        'You must be an active owner or manager of this verified organizer.',
      );
    }

    let limit = 50;

    if (limitInput !== undefined) {
      if (!/^\d+$/.test(limitInput)) {
        throw new BadRequestException(
          'Limit must be a whole number between 1 and 100.',
        );
      }

      limit = Number(limitInput);

      if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
        throw new BadRequestException(
          'Limit must be a whole number between 1 and 100.',
        );
      }
    }

    if (cursor !== undefined) {
      if (cursor.trim().length === 0) {
        throw new BadRequestException('Cursor cannot be empty.');
      }

      const cursorRecord = await this.prisma.auditLog.findFirst({
        where: {
          id: cursor,
          eventId,
        },
        select: { id: true },
      });

      if (!cursorRecord) {
        throw new BadRequestException(
          'The supplied cursor is invalid for this event.',
        );
      }
    }

    const logs = await this.prisma.auditLog.findMany({
      where: { eventId },
      orderBy: [
        { createdAt: 'desc' },
        { id: 'desc' },
      ],
      take: limit + 1,
      ...(cursor && {
        cursor: { id: cursor },
        skip: 1,
      }),
      select: {
        id: true,
        action: true,
        actorId: true,
        eventId: true,
        targetUserId: true,
        metadata: true,
        createdAt: true,
      },
    });

    const hasMore = logs.length > limit;
    const page = hasMore ? logs.slice(0, limit) : logs;

    return {
      eventId,
      logs: page,
      totalReturned: page.length,
      limit,
      nextCursor: hasMore ? page[page.length - 1].id : null,
    };
  }
}
