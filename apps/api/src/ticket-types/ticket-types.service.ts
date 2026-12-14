
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';
import { CreateTicketTypeDto } from './dto/create-ticket-type.dto.js';
import { UpdateTicketTypeDto } from './dto/update-ticket-type.dto.js';

@Injectable()
export class TicketTypesService {
  constructor(private readonly prisma: PrismaService) {}

  private async authorizeEvent(eventId: string, userId: string) {
    const event = await this.prisma.event.findUnique({
      where: { id: eventId },
      select: {
        id: true,
        organizerId: true,
        status: true,
        startsAt: true,
        endsAt: true,
        salesStartAt: true,
        salesEndAt: true,
      },
    });

    if (!event) {
      throw new NotFoundException('Event not found.');
    }

    if (!event.organizerId) {
      throw new ForbiddenException(
        'Only organizer-owned events can have organizer-managed ticket types.',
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
      select: { id: true },
    });

    if (!organizer) {
      throw new ForbiddenException(
        'You must be an active owner or manager of the verified organizer.',
      );
    }

    if (['CANCELLED', 'COMPLETED'].includes(event.status)) {
      throw new BadRequestException(
        'Ticket types cannot be managed for cancelled or completed events.',
      );
    }

    return event;
  }

  private validateOrderLimits(
    minPerOrder: number,
    maxPerOrder: number,
  ) {
    if (minPerOrder > maxPerOrder) {
      throw new BadRequestException(
        'Minimum tickets per order cannot exceed the maximum.',
      );
    }
  }

  private validateSalesDates(
    event: {
      startsAt: Date;
      endsAt: Date;
      salesStartAt: Date | null;
      salesEndAt: Date | null;
    },
    salesStartAt: Date | null,
    salesEndAt: Date | null,
  ) {
    if (salesStartAt && salesEndAt && salesEndAt <= salesStartAt) {
      throw new BadRequestException(
        'Ticket sales end must be after ticket sales start.',
      );
    }

    if (salesStartAt && salesStartAt >= event.startsAt) {
      throw new BadRequestException(
        'Ticket sales must start before the event begins.',
      );
    }

    if (salesEndAt && salesEndAt > event.endsAt) {
      throw new BadRequestException(
        'Ticket sales cannot end after the event.',
      );
    }

    if (
      event.salesStartAt &&
      salesStartAt &&
      salesStartAt < event.salesStartAt
    ) {
      throw new BadRequestException(
        'Ticket sales cannot start before the event sales period.',
      );
    }

    if (
      event.salesEndAt &&
      salesEndAt &&
      salesEndAt > event.salesEndAt
    ) {
      throw new BadRequestException(
        'Ticket sales cannot end after the event sales period.',
      );
    }
  }

  async create(
    eventId: string,
    userId: string,
    dto: CreateTicketTypeDto,
  ) {
    const event = await this.authorizeEvent(eventId, userId);

    const minPerOrder = dto.minPerOrder ?? 1;
    const maxPerOrder = dto.maxPerOrder ?? 10;

    this.validateOrderLimits(minPerOrder, maxPerOrder);

    const salesStartAt = dto.salesStartAt
      ? new Date(dto.salesStartAt)
      : event.salesStartAt;

    const salesEndAt = dto.salesEndAt
      ? new Date(dto.salesEndAt)
      : event.salesEndAt;

    this.validateSalesDates(event, salesStartAt, salesEndAt);

    if (dto.quantity < minPerOrder) {
      throw new BadRequestException(
        'Ticket quantity cannot be lower than the minimum order quantity.',
      );
    }

    return this.prisma.ticketType.create({
      data: {
        eventId,
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        price: dto.price.toFixed(2),
        quantity: dto.quantity,
        minPerOrder,
        maxPerOrder,
        salesStartAt,
        salesEndAt,
      },
    });
  }

  async findPublic(eventId: string) {
    const event = await this.prisma.event.findFirst({
      where: {
        id: eventId,
        status: 'PUBLISHED',
      },
      select: {
        id: true,
        startsAt: true,
        endsAt: true,
        salesStartAt: true,
        salesEndAt: true,
      },
    });

    if (!event) {
      throw new NotFoundException('Published event not found.');
    }

    const ticketTypes = await this.prisma.ticketType.findMany({
      where: {
        eventId,
        status: 'ACTIVE',
      },
      orderBy: [
        { price: 'asc' },
        { name: 'asc' },
      ],
    });

    const now = new Date();

    return ticketTypes.map((ticketType) => {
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
  }
  async findManage(eventId: string, userId: string) {
    await this.authorizeEvent(eventId, userId);

    const ticketTypes = await this.prisma.ticketType.findMany({
      where: { eventId },
      orderBy: { createdAt: 'asc' },
    });

    return ticketTypes.map((ticketType) => ({
      ...ticketType,
      availableQuantity:
        ticketType.quantity -
        ticketType.reservedQuantity -
        ticketType.soldQuantity,
    }));
  }

  async update(
    ticketTypeId: string,
    userId: string,
    dto: UpdateTicketTypeDto,
  ) {
    const ticketType = await this.prisma.ticketType.findUnique({
      where: { id: ticketTypeId },
      include: {
        event: {
          select: {
            id: true,
            organizerId: true,
            status: true,
            startsAt: true,
            endsAt: true,
            salesStartAt: true,
            salesEndAt: true,
          },
        },
      },
    });

    if (!ticketType) {
      throw new NotFoundException('Ticket type not found.');
    }

    await this.authorizeEvent(ticketType.eventId, userId);

    const minPerOrder = dto.minPerOrder ?? ticketType.minPerOrder;
    const maxPerOrder = dto.maxPerOrder ?? ticketType.maxPerOrder;

    this.validateOrderLimits(minPerOrder, maxPerOrder);

    const quantity = dto.quantity ?? ticketType.quantity;
    const committedQuantity =
      ticketType.reservedQuantity + ticketType.soldQuantity;

    if (quantity < committedQuantity) {
      throw new BadRequestException(
        `Quantity cannot be lower than the ${committedQuantity} tickets already reserved or sold.`,
      );
    }

    if (quantity < minPerOrder) {
      throw new BadRequestException(
        'Ticket quantity cannot be lower than the minimum order quantity.',
      );
    }

    const salesStartAt =
      dto.salesStartAt === undefined
        ? ticketType.salesStartAt
        : dto.salesStartAt
          ? new Date(dto.salesStartAt)
          : null;

    const salesEndAt =
      dto.salesEndAt === undefined
        ? ticketType.salesEndAt
        : dto.salesEndAt
          ? new Date(dto.salesEndAt)
          : null;

    this.validateSalesDates(
      ticketType.event,
      salesStartAt,
      salesEndAt,
    );

    return this.prisma.ticketType.update({
      where: { id: ticketTypeId },
      data: {
        ...(dto.name !== undefined && {
          name: dto.name.trim(),
        }),
        ...(dto.description !== undefined && {
          description: dto.description?.trim() || null,
        }),
        ...(dto.price !== undefined && {
          price: dto.price.toFixed(2),
        }),
        ...(dto.quantity !== undefined && {
          quantity: dto.quantity,
        }),
        ...(dto.minPerOrder !== undefined && {
          minPerOrder: dto.minPerOrder,
        }),
        ...(dto.maxPerOrder !== undefined && {
          maxPerOrder: dto.maxPerOrder,
        }),
        ...(dto.salesStartAt !== undefined && {
          salesStartAt,
        }),
        ...(dto.salesEndAt !== undefined && {
          salesEndAt,
        }),
      },
    });
  }

  async deactivate(ticketTypeId: string, userId: string) {
    const ticketType = await this.prisma.ticketType.findUnique({
      where: { id: ticketTypeId },
      select: {
        id: true,
        eventId: true,
      },
    });

    if (!ticketType) {
      throw new NotFoundException('Ticket type not found.');
    }

    await this.authorizeEvent(ticketType.eventId, userId);

    return this.prisma.ticketType.update({
      where: { id: ticketTypeId },
      data: { status: 'INACTIVE' },
    });
  }
}
