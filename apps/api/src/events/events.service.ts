
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreatePlatformEventDto } from './dto/create-platform-event.dto.js';
import { CreateEventDto } from './dto/create-event.dto.js';
import { UpdateEventDto } from './dto/update-event.dto.js';
import { PublicEventQueryDto } from './dto/public-event-query.dto.js';

const EVENT_TIMEZONE = 'Africa/Addis_Ababa';

const EVENT_REVIEW_ROLES = [
  'SUPER_ADMIN',
  'ADMIN',
  'EVENT_MODERATOR',
];

@Injectable()
export class EventsService {
  constructor(private readonly prisma: PrismaService) {}

  private isEventModerator(roles: string[]): boolean {
    return roles.some((role) => EVENT_REVIEW_ROLES.includes(role));
  }

  private createSlug(title: string): string {
    const base =
      title
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 100) || 'event';

    return `${base}-${randomUUID().slice(0, 8)}`;
  }

  private validateDates(data: {
    startsAt: Date;
    endsAt: Date;
    salesStartAt?: Date | null;
    salesEndAt?: Date | null;
  }): void {
    if (data.endsAt <= data.startsAt) {
      throw new BadRequestException(
        'Event end date must be after its start date.',
      );
    }

    if (
      data.salesStartAt &&
      data.salesEndAt &&
      data.salesEndAt <= data.salesStartAt
    ) {
      throw new BadRequestException(
        'Ticket sales end date must be after sales start date.',
      );
    }

    if (
      data.salesStartAt &&
      data.salesStartAt >= data.startsAt
    ) {
      throw new BadRequestException(
        'Ticket sales must start before the event begins.',
      );
    }

    if (
      data.salesEndAt &&
      data.salesEndAt > data.endsAt
    ) {
      throw new BadRequestException(
        'Ticket sales cannot end after the event ends.',
      );
    }
  }

  private async getVerifiedOrganizer(
    organizerId: string,
    userId: string,
  ) {
    const organizer = await this.prisma.organizer.findFirst({
      where: {
        id: organizerId,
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
        name: true,
      },
    });

    if (!organizer) {
      throw new ForbiddenException(
        'You must be an active owner or manager of a verified organizer to manage its events.',
      );
    }

    return organizer;
  }

  private async validateCategoryAndVenue(
    categoryId: string,
    venueId?: string,
    organizerId?: string | null,
  ): Promise<void> {
    const category = await this.prisma.category.findUnique({
      where: { id: categoryId },
      select: { id: true },
    });

    if (!category) {
      throw new BadRequestException('The selected category does not exist.');
    }

    if (venueId) {
      const venue = await this.prisma.venue.findUnique({
        where: { id: venueId },
        select: {
          id: true,
          organizerId: true,
        },
      });

      if (!venue) {
        throw new BadRequestException('The selected venue does not exist.');
      }

      const isSharedVenue = venue.organizerId === null;
      const belongsToOrganizer =
        organizerId !== undefined &&
        organizerId !== null &&
        venue.organizerId === organizerId;

      if (!isSharedVenue && !belongsToOrganizer) {
        throw new ForbiddenException(
          'You can only use shared venues or venues belonging to your organizer.',
        );
      }
    }
  }

  async create(userId: string, dto: CreateEventDto) {
    await this.getVerifiedOrganizer(dto.organizerId, userId);

    await this.validateCategoryAndVenue(
      dto.categoryId,
      dto.venueId,
      dto.organizerId,
    );

    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);
    const salesStartAt = dto.salesStartAt
      ? new Date(dto.salesStartAt)
      : null;
    const salesEndAt = dto.salesEndAt
      ? new Date(dto.salesEndAt)
      : null;

    this.validateDates({
      startsAt,
      endsAt,
      salesStartAt,
      salesEndAt,
    });

    const event = await this.prisma.event.create({
      data: {
        title: dto.title.trim(),
        slug: this.createSlug(dto.title),
        description: dto.description?.trim() || null,
        organizerId: dto.organizerId,
        categoryId: dto.categoryId,
        venueId: dto.venueId || null,
        createdById: userId,
        startsAt,
        endsAt,
        salesStartAt,
        salesEndAt,
        timezone: EVENT_TIMEZONE,
        status: 'DRAFT',
      },
      include: {
        category: true,
        venue: true,
        organizer: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    return {
      message: 'Event draft created successfully.',
      event,
    };
  }

  async createPlatformEvent(
    adminId: string,
    dto: CreatePlatformEventDto,
  ) {
    await this.validateCategoryAndVenue(
      dto.categoryId,
      dto.venueId,
      null,
    );

    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);
    const salesStartAt = dto.salesStartAt
      ? new Date(dto.salesStartAt)
      : null;
    const salesEndAt = dto.salesEndAt
      ? new Date(dto.salesEndAt)
      : null;

    this.validateDates({
      startsAt,
      endsAt,
      salesStartAt,
      salesEndAt,
    });

    const event = await this.prisma.event.create({
      data: {
        title: dto.title.trim(),
        slug: this.createSlug(dto.title),
        description: dto.description?.trim() || null,
        organizerId: null,
        categoryId: dto.categoryId,
        venueId: dto.venueId || null,
        createdById: adminId,
        startsAt,
        endsAt,
        salesStartAt,
        salesEndAt,
        timezone: EVENT_TIMEZONE,
        status: 'DRAFT',
      },
      include: {
        category: true,
        venue: true,
        organizer: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    return {
      message: 'Platform event draft created successfully.',
      event,
    };
  }

  async findMine(userId: string) {
    return this.prisma.event.findMany({
      where: {
        organizer: {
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
      include: {
        category: true,
        venue: true,
        organizer: {
          select: {
            id: true,
            name: true,
            status: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async findPublic(query: PublicEventQueryDto = {}) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 50;
    const sort = query.sort ?? 'upcoming';

    const fromDate = query.from ? new Date(query.from) : undefined;
    const toDate = query.to ? new Date(query.to) : undefined;

    // A date-only "to" value includes the entire selected calendar day.
    if (
      toDate &&
      query.to &&
      /^\d{4}-\d{2}-\d{2}$/.test(query.to)
    ) {
      toDate.setUTCHours(23, 59, 59, 999);
    }

    if (fromDate && toDate && fromDate > toDate) {
      throw new BadRequestException(
        'The from date must be earlier than or equal to the to date.',
      );
    }

    const where = {
      status: 'PUBLISHED' as const,
      ...(query.search
        ? {
            OR: [
              {
                title: {
                  contains: query.search,
                  mode: 'insensitive' as const,
                },
              },
              {
                description: {
                  contains: query.search,
                  mode: 'insensitive' as const,
                },
              },
            ],
          }
        : {}),
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      ...(query.city
        ? {
            venue: {
              is: {
                city: {
                  contains: query.city,
                  mode: 'insensitive' as const,
                },
              },
            },
          }
        : {}),
      ...(query.from || query.to
        ? {
            startsAt: {
              ...(fromDate ? { gte: fromDate } : {}),
              ...(toDate ? { lte: toDate } : {}),
            },
          }
        : {}),
    };

    const orderBy =
      sort === 'newest'
        ? [{ createdAt: 'desc' as const }]
        : [{ startsAt: 'asc' as const }, { createdAt: 'desc' as const }];

    const skip = (page - 1) * limit;

    const [events, total] = await Promise.all([
      this.prisma.event.findMany({
        where,
        include: {
          category: true,
          venue: true,
          organizer: {
            select: {
              id: true,
              name: true,
            },
          },
        },
        orderBy,
        skip,
        take: limit,
      }),
      this.prisma.event.count({ where }),
    ]);

    const totalPages = Math.ceil(total / limit);

    return {
      events,
      pagination: {
        page,
        limit,
        total,
        totalPages,
        hasNextPage: page < totalPages,
        hasPreviousPage: page > 1 && total > 0,
      },
    };
  }
  async findPending() {
    return this.prisma.event.findMany({
      where: {
        status: 'PENDING_APPROVAL',
      },
      include: {
        category: true,
        venue: true,
        organizer: {
          select: {
            id: true,
            name: true,
          },
        },
        creator: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            email: true,
          },
        },
      },
      orderBy: {
        createdAt: 'asc',
      },
    });
  }

  async findPublicDetails(identifier: string) {
    const event = await this.prisma.event.findFirst({
      where: {
        status: 'PUBLISHED',
        OR: [
          { id: identifier },
          { slug: identifier },
        ],
      },
      select: {
        id: true,
        title: true,
        slug: true,
        description: true,
        startsAt: true,
        endsAt: true,
        salesStartAt: true,
        salesEndAt: true,
        timezone: true,
        createdAt: true,
        category: {
          select: {
            id: true,
            name: true,
            slug: true,
            description: true,
          },
        },
        venue: {
          select: {
            id: true,
            name: true,
            address: true,
            city: true,
            region: true,
            country: true,
            latitude: true,
            longitude: true,
            description: true,
          },
        },
        organizer: {
          select: {
            id: true,
            name: true,
            slug: true,
            description: true,
          },
        },
        ticketTypes: {
          where: {
            status: 'ACTIVE',
          },
          select: {
            id: true,
            name: true,
            description: true,
            price: true,
            reservedQuantity: true,
            soldQuantity: true,
            quantity: true,
            minPerOrder: true,
            maxPerOrder: true,
            salesStartAt: true,
            salesEndAt: true,
          },
          orderBy: [
            { price: 'asc' },
            { name: 'asc' },
          ],
        },
      },
    });

    if (!event) {
      throw new NotFoundException('Published event not found.');
    }

    const now = new Date();

    const ticketTypes = event.ticketTypes.map((ticketType) => {
      const availableQuantity = Math.max(
        0,
        ticketType.quantity -
          ticketType.reservedQuantity -
          ticketType.soldQuantity,
      );

      const eventSalesEnded =
        (event.salesEndAt !== null && event.salesEndAt <= now) ||
        event.startsAt <= now ||
        event.endsAt <= now;

      const ticketSalesEnded =
        ticketType.salesEndAt !== null &&
        ticketType.salesEndAt <= now;

      const eventSalesNotStarted =
        event.salesStartAt !== null &&
        event.salesStartAt > now;

      const ticketSalesNotStarted =
        ticketType.salesStartAt !== null &&
        ticketType.salesStartAt > now;

      let salesStatus: 'NOT_STARTED' | 'ON_SALE' | 'ENDED';

      if (eventSalesEnded || ticketSalesEnded) {
        salesStatus = 'ENDED';
      } else if (eventSalesNotStarted || ticketSalesNotStarted) {
        salesStatus = 'NOT_STARTED';
      } else {
        salesStatus = 'ON_SALE';
      }

      return {
        id: ticketType.id,
        name: ticketType.name,
        description: ticketType.description,
        price: ticketType.price,
        minPerOrder: ticketType.minPerOrder,
        maxPerOrder: ticketType.maxPerOrder,
        salesStartAt: ticketType.salesStartAt,
        salesEndAt: ticketType.salesEndAt,
        availableQuantity,
        isSoldOut: availableQuantity === 0,
        salesStatus,
        isOnSale:
          salesStatus === 'ON_SALE' &&
          availableQuantity > 0,
      };
    });

    return {
      ...event,
      ticketTypes,
    };
  }
  async findOne(
    eventId: string,
    userId?: string,
    roles: string[] = [],
  ) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      include: {
        category: true,
        venue: true,
        organizer: {
          select: {
            id: true,
            name: true,
            status: true,
          },
        },
        creator: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
          },
        },
      },
    });

    if (!event) {
      throw new NotFoundException('Event not found.');
    }

    if (event.status === 'PUBLISHED') {
      return event;
    }

    if (userId && this.isEventModerator(roles)) {
      return event;
    }

    if (userId && event.organizerId) {
      const membership = await this.prisma.organizerMember.findFirst({
        where: {
          organizerId: event.organizerId,
          userId,
          status: 'ACTIVE',
          role: {
            in: ['OWNER', 'MANAGER'],
          },
        },
        select: { id: true },
      });

      if (membership) {
        return event;
      }
    }

    throw new NotFoundException('Event not found.');
  }

  async update(
    eventId: string,
    userId: string,
    dto: UpdateEventDto,
  ) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
    });

    if (!event) {
      throw new NotFoundException('Event not found.');
    }

    if (!event.organizerId) {
      throw new ForbiddenException(
        'This event cannot be managed by an organizer.',
      );
    }

    await this.getVerifiedOrganizer(event.organizerId, userId);

    if (!['DRAFT', 'REJECTED'].includes(event.status)) {
      throw new BadRequestException(
        'Only draft or rejected events can be edited.',
      );
    }

    const categoryId = dto.categoryId ?? event.categoryId;
    const venueId =
      dto.venueId === undefined ? event.venueId : dto.venueId || null;

    await this.validateCategoryAndVenue(
      categoryId,
      venueId ?? undefined,
      event.organizerId,
    );

    const startsAt = dto.startsAt
      ? new Date(dto.startsAt)
      : event.startsAt;

    const endsAt = dto.endsAt
      ? new Date(dto.endsAt)
      : event.endsAt;

    const salesStartAt =
      dto.salesStartAt === undefined
        ? event.salesStartAt
        : dto.salesStartAt
          ? new Date(dto.salesStartAt)
          : null;

    const salesEndAt =
      dto.salesEndAt === undefined
        ? event.salesEndAt
        : dto.salesEndAt
          ? new Date(dto.salesEndAt)
          : null;

    this.validateDates({
      startsAt,
      endsAt,
      salesStartAt,
      salesEndAt,
    });

    const updated = await this.prisma.event.update({
      where: { id: eventId },
      data: {
        ...(dto.title !== undefined && {
          title: dto.title.trim(),
          slug: this.createSlug(dto.title),
        }),
        ...(dto.description !== undefined && {
          description: dto.description.trim() || null,
        }),
        categoryId,
        venueId,
        startsAt,
        endsAt,
        salesStartAt,
        salesEndAt,
        ...(event.status === 'REJECTED' && {
          rejectionReason: null,
          reviewedById: null,
          reviewedAt: null,
        }),
      },
      include: {
        category: true,
        venue: true,
        organizer: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    return {
      message: 'Event updated successfully.',
      event: updated,
    };
  }

  async submit(eventId: string, userId: string) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
    });

    if (!event) {
      throw new NotFoundException('Event not found.');
    }

    if (!event.organizerId) {
      throw new ForbiddenException('This event has no organizer.');
    }

    await this.getVerifiedOrganizer(event.organizerId, userId);

    if (!['DRAFT', 'REJECTED'].includes(event.status)) {
      throw new BadRequestException(
        'Only draft or rejected events can be submitted.',
      );
    }

    const result = await this.prisma.event.updateMany({
      where: {
        id: eventId,
        status: event.status,
      },
      data: {
        status: 'PENDING_APPROVAL',
        reviewedById: null,
        reviewedAt: null,
        rejectionReason: null,
      },
    });

    if (result.count !== 1) {
      throw new BadRequestException(
        'The event changed while you were submitting it. Please try again.',
      );
    }

    return {
      message: 'Event submitted for approval.',
      event: await this.prisma.event.findUnique({
        where: { id: eventId },
      }),
    };
  }

  async submitPlatformEvent(eventId: string, adminId: string) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
    });

    if (!event) {
      throw new NotFoundException('Event not found.');
    }

    if (event.organizerId !== null) {
      throw new ForbiddenException(
        'Only platform events can be submitted through this route.',
      );
    }

    if (event.createdById !== adminId) {
      throw new ForbiddenException(
        'Only the administrator who created this platform event can submit it.',
      );
    }

    if (!['DRAFT', 'REJECTED'].includes(event.status)) {
      throw new BadRequestException(
        'Only draft or rejected platform events can be submitted.',
      );
    }

    const result = await this.prisma.event.updateMany({
      where: {
        id: eventId,
        organizerId: null,
        status: event.status,
      },
      data: {
        status: 'PENDING_APPROVAL',
        reviewedById: null,
        reviewedAt: null,
        rejectionReason: null,
      },
    });

    if (result.count !== 1) {
      throw new BadRequestException(
        'The event changed while you were submitting it. Please try again.',
      );
    }

    return {
      message: 'Platform event submitted for approval.',
      event: await this.prisma.event.findUnique({
        where: { id: eventId },
      }),
    };
  }

  async approve(eventId: string, reviewerId: string) {
    const existingEvent = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: {
        id: true,
        organizerId: true,
        createdById: true,
      },
    });

    if (!existingEvent) {
      throw new NotFoundException('Event not found.');
    }

    if (
      existingEvent.organizerId === null &&
      existingEvent.createdById === reviewerId
    ) {
      throw new ForbiddenException(
        'You cannot approve a platform event that you created.',
      );
    }

    const result = await this.prisma.event.updateMany({
      where: {
        id: eventId,
        status: 'PENDING_APPROVAL',
      },
      data: {
        status: 'APPROVED',
        reviewedById: reviewerId,
        reviewedAt: new Date(),
        rejectionReason: null,
      },
    });

    if (result.count !== 1) {
      throw new BadRequestException(
        'Only pending events can be approved.',
      );
    }

    return {
      message: 'Event approved successfully.',
      event: await this.prisma.event.findUnique({
        where: { id: eventId },
      }),
    };
  }

  async reject(
    eventId: string,
    reviewerId: string,
    reason: string,
  ) {
    const cleanReason = reason?.trim();

    if (!cleanReason || cleanReason.length < 3) {
      throw new BadRequestException(
        'Please provide a rejection reason.',
      );
    }

    const existingEvent = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: {
        id: true,
        organizerId: true,
        createdById: true,
      },
    });

    if (!existingEvent) {
      throw new NotFoundException('Event not found.');
    }

    if (
      existingEvent.organizerId === null &&
      existingEvent.createdById === reviewerId
    ) {
      throw new ForbiddenException(
        'You cannot review a platform event that you created.',
      );
    }

    const result = await this.prisma.event.updateMany({
      where: {
        id: eventId,
        status: 'PENDING_APPROVAL',
      },
      data: {
        status: 'REJECTED',
        reviewedById: reviewerId,
        reviewedAt: new Date(),
        rejectionReason: cleanReason,
      },
    });

    if (result.count !== 1) {
      throw new BadRequestException(
        'Only pending events can be rejected.',
      );
    }

    return {
      message: 'Event rejected.',
      event: await this.prisma.event.findUnique({
        where: { id: eventId },
      }),
    };
  }

  async publish(eventId: string, userId: string) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
    });

    if (!event) {
      throw new NotFoundException('Event not found.');
    }

    if (!event.organizerId) {
      throw new ForbiddenException('This event has no organizer.');
    }

    await this.getVerifiedOrganizer(event.organizerId, userId);

    if (event.status !== 'APPROVED') {
      throw new BadRequestException(
        'Only approved events can be published.',
      );
    }

    const result = await this.prisma.event.updateMany({
      where: {
        id: eventId,
        status: 'APPROVED',
      },
      data: {
        status: 'PUBLISHED',
      },
    });

    if (result.count !== 1) {
      throw new BadRequestException(
        'The event could not be published. Please refresh and try again.',
      );
    }

    return {
      message: 'Event published successfully.',
      event: await this.prisma.event.findUnique({
        where: { id: eventId },
      }),
    };
  }

  async publishPlatformEvent(eventId: string) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: {
        id: true,
        organizerId: true,
        status: true,
      },
    });

    if (!event) {
      throw new NotFoundException('Event not found.');
    }

    if (event.organizerId !== null) {
      throw new ForbiddenException(
        'Only platform events can be published through this route.',
      );
    }

    if (event.status !== 'APPROVED') {
      throw new BadRequestException(
        'Only approved platform events can be published.',
      );
    }

    const result = await this.prisma.event.updateMany({
      where: {
        id: eventId,
        organizerId: null,
        status: 'APPROVED',
      },
      data: {
        status: 'PUBLISHED',
      },
    });

    if (result.count !== 1) {
      throw new BadRequestException(
        'The event could not be published. Please refresh and try again.',
      );
    }

    return {
      message: 'Platform event published successfully.',
      event: await this.prisma.event.findUnique({
        where: { id: eventId },
      }),
    };
  }
}
