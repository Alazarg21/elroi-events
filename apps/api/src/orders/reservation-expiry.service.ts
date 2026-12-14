import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';

import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class ReservationExpiryService {
  private readonly logger = new Logger(ReservationExpiryService.name);

  constructor(private readonly prisma: PrismaService) {}

  @Cron(CronExpression.EVERY_MINUTE)
  async handleReservationExpiry(): Promise<void> {
    const now = new Date();

    const pendingOrders = await this.prisma.order.findMany({
      where: {
        status: 'PENDING_PAYMENT',
        reservationExpiresAt: { lte: now },
      },
      select: { id: true },
    });

    const submittedOrders = await this.prisma.order.findMany({
      where: {
        status: 'PAYMENT_SUBMITTED',
        reservationExpiresAt: { lte: now },
        payment: {
          is: {
            status: 'SUBMITTED',
            reviewDeadline: { lte: now },
          },
        },
      },
      select: { id: true },
    });

    let expiredCount = 0;
    let failedCount = 0;

    for (const order of [...pendingOrders, ...submittedOrders]) {
      try {
        const expired = await this.expireOrder(order.id, now);

        if (expired) {
          expiredCount++;
        }
      } catch (error) {
        failedCount++;

        this.logger.error(
          `Could not expire order ${order.id}: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    }

    if (expiredCount > 0 || failedCount > 0) {
      this.logger.log(
        `Reservation expiry completed. Expired: ${expiredCount}; Failed: ${failedCount}.`,
      );
    }
  }

  private async expireOrder(
    orderId: string,
    now: Date,
  ): Promise<boolean> {
    return this.prisma.$transaction(async (tx) => {
      const order = await tx.order.findUnique({
        where: { id: orderId },
        select: {
          id: true,
          status: true,
          reservationExpiresAt: true,
          payment: {
            select: {
              id: true,
              status: true,
              reviewDeadline: true,
            },
          },
          items: {
            select: {
              ticketTypeId: true,
              quantity: true,
            },
          },
        },
      });

      if (!order || !order.reservationExpiresAt ||
          order.reservationExpiresAt > now) {
        return false;
      }

      if (order.status === 'PENDING_PAYMENT') {
        const result = await tx.order.updateMany({
          where: {
            id: order.id,
            status: 'PENDING_PAYMENT',
            reservationExpiresAt: { lte: now },
          },
          data: {
            status: 'EXPIRED',
          },
        });

        if (result.count !== 1) {
          return false;
        }
      } else if (order.status === 'PAYMENT_SUBMITTED') {
        const payment = order.payment;

        if (
          !payment ||
          payment.status !== 'SUBMITTED' ||
          !payment.reviewDeadline ||
          payment.reviewDeadline > now
        ) {
          return false;
        }

        const paymentResult = await tx.payment.updateMany({
          where: {
            id: payment.id,
            status: 'SUBMITTED',
            reviewDeadline: { lte: now },
          },
          data: {
            status: 'EXPIRED',
          },
        });

        if (paymentResult.count !== 1) {
          return false;
        }

        const orderResult = await tx.order.updateMany({
          where: {
            id: order.id,
            status: 'PAYMENT_SUBMITTED',
            reservationExpiresAt: { lte: now },
          },
          data: {
            status: 'EXPIRED',
          },
        });

        if (orderResult.count !== 1) {
          throw new Error(
            'Order status changed while expiring its submitted payment.',
          );
        }
      } else {
        return false;
      }

      // Release each reserved ticket quantity exactly once.
      // Any failure rolls back the status changes above.
      for (const item of order.items) {
        const inventoryResult = await tx.ticketType.updateMany({
          where: {
            id: item.ticketTypeId,
            reservedQuantity: { gte: item.quantity },
          },
          data: {
            reservedQuantity: {
              decrement: item.quantity,
            },
          },
        });

        if (inventoryResult.count !== 1) {
          throw new Error(
            `Could not safely release ${item.quantity} reserved ticket(s) for ticket type ${item.ticketTypeId}.`,
          );
        }
      }

      return true;
    });
  }
}
