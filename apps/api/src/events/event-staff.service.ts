import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';
import { CreateEventStaffDto } from './dto/create-event-staff.dto.js';
import { UpdateEventStaffDto } from './dto/update-event-staff.dto.js';

@Injectable()
export class EventStaffService {
  constructor(private readonly prisma: PrismaService) {}

  private async getAuthorizedEvent(eventId: string, userId: string) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: {
        id: true,
        title: true,
        organizerId: true,
      },
    });

    if (!event) {
      throw new NotFoundException('Event not found.');
    }

    if (!event.organizerId) {
      throw new ForbiddenException(
        'Platform-owned events cannot be managed through organizer staff management.',
      );
    }

    const organizer = await this.prisma.organizer.findFirst({
      where: {
        id: event.organizerId,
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
      select: {
        id: true,
      },
    });

    if (!organizer) {
      throw new ForbiddenException(
        'You must be an active owner or manager of this verified organizer.',
      );
    }

    return event;
  }

  async create(eventId: string, actorId: string, dto: CreateEventStaffDto) {
    await this.getAuthorizedEvent(eventId, actorId);

    const targetUser = await this.prisma.user.findUnique({
      where: { id: dto.userId },
      select: { id: true, status: true },
    });

    if (!targetUser || targetUser.status !== 'ACTIVE') {
      throw new BadRequestException(
        'The selected user does not exist or is not active.',
      );
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const staff = await tx.eventStaff.create({
          data: {
            eventId,
            userId: targetUser.id,
            role: dto.role,
            active: true,
          },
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

        await tx.auditLog.create({
          data: {
            action: 'STAFF_ASSIGNED',
            actorId,
            eventId,
            targetUserId: targetUser.id,
            metadata: {
              after: {
                role: dto.role,
                active: true,
              },
            },
          },
        });

        return {
          message: 'Event staff assigned successfully.',
          staff,
        };
      });
    } catch (error: unknown) {
      const errorCode =
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        typeof error.code === 'string'
          ? error.code
          : undefined;

      if (errorCode === 'P2002') {
        throw new ConflictException(
          'This user is already assigned to this event.',
        );
      }

      throw error;
    }
  }

  async findAll(eventId: string, actorId: string) {
    await this.getAuthorizedEvent(eventId, actorId);

    const staff = await this.prisma.eventStaff.findMany({
      where: { eventId },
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
      orderBy: { createdAt: 'asc' },
    });

    return { staff, total: staff.length };
  }

  async update(
    eventId: string,
    staffId: string,
    actorId: string,
    dto: UpdateEventStaffDto,
  ) {
    await this.getAuthorizedEvent(eventId, actorId);

    if (dto.role === undefined && dto.active === undefined) {
      throw new BadRequestException(
        'Provide at least one field: role or active.',
      );
    }

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.eventStaff.findFirst({
        where: { id: staffId, eventId },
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

      if (!existing) {
        throw new NotFoundException(
          'Staff assignment not found for this event.',
        );
      }

      const roleChanged =
        dto.role !== undefined && dto.role !== existing.role;

      const activeChanged =
        dto.active !== undefined && dto.active !== existing.active;

      if (!roleChanged && !activeChanged) {
        return {
          message: 'No changes were necessary.',
          staff: existing,
        };
      }

      const staff = await tx.eventStaff.update({
        where: { id: staffId },
        data: {
          ...(roleChanged && { role: dto.role }),
          ...(activeChanged && { active: dto.active }),
        },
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

      if (roleChanged) {
        await tx.auditLog.create({
          data: {
            action: 'STAFF_ROLE_UPDATED',
            actorId,
            eventId,
            targetUserId: existing.userId,
            metadata: {
              before: {
                role: existing.role,
              },
              after: {
                role: staff.role,
              },
            },
          },
        });
      }

      if (activeChanged) {
        await tx.auditLog.create({
          data: {
            action: staff.active
              ? 'STAFF_ACTIVATED'
              : 'STAFF_DEACTIVATED',
            actorId,
            eventId,
            targetUserId: existing.userId,
            metadata: {
              before: {
                active: existing.active,
              },
              after: {
                active: staff.active,
              },
            },
          },
        });
      }

      return {
        message: 'Event staff assignment updated successfully.',
        staff,
      };
    });
  }

  async remove(eventId: string, staffId: string, actorId: string) {
    await this.getAuthorizedEvent(eventId, actorId);

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.eventStaff.findFirst({
        where: { id: staffId, eventId },
        select: {
          id: true,
          userId: true,
          role: true,
          active: true,
        },
      });

      if (!existing) {
        throw new NotFoundException(
          'Staff assignment not found for this event.',
        );
      }

      await tx.eventStaff.delete({
        where: { id: existing.id },
      });

      await tx.auditLog.create({
        data: {
          action: 'STAFF_REMOVED',
          actorId,
          eventId,
          targetUserId: existing.userId,
          metadata: {
            before: {
              role: existing.role,
              active: existing.active,
            },
          },
        },
      });

      return {
        message: 'Event staff assignment removed successfully.',
      };
    });
  }
}
