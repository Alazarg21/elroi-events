import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  createHash,
  createHmac,
  randomBytes,
  randomUUID,
} from 'node:crypto';

import { PrismaService } from '../prisma/prisma.service.js';
import { SupabaseStorageService } from '../storage/supabase-storage.service.js';
import { SubmitPaymentDto } from './dto/submit-payment.dto.js';

const PAYMENT_REVIEW_HOURS = 24;
const QR_TOKEN_PREFIX = 'elroi-ticket-qr:v1:';

export interface PaymentProofUpload {
  buffer: Buffer;
}

@Injectable()
export class PaymentsService {
  private readonly logger = new Logger(PaymentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: SupabaseStorageService,
  ) {}

  async findPendingOrganizerPayments(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        status: true,
        roles: {
          select: {
            role: true,
          },
        },
        organizerMemberships: {
          where: {
            status: 'ACTIVE',
            role: { in: ['OWNER', 'PAYMENT_VERIFIER'] },
          },
          select: {
            organizerId: true,
          },
        },
      },
    });

    if (!user || user.status !== 'ACTIVE') {
      throw new ForbiddenException('Your account is not active.');
    }

    const organizerIds = user.organizerMemberships.map(
      (membership) => membership.organizerId,
    );

    const platformRoles = ['SUPER_ADMIN', 'ADMIN', 'PAYMENT_VERIFIER'];
    const canReviewPlatformPayments = user.roles.some(
      (item) => platformRoles.includes(item.role),
    );

    const paymentScopes = [];

    if (organizerIds.length > 0) {
      paymentScopes.push({
        verificationOwnerType: 'ORGANIZER' as const,
        verificationOwnerId: { in: organizerIds },
        order: {
          event: {
            organizerId: { in: organizerIds },
          },
        },
      });
    }

    if (canReviewPlatformPayments) {
      paymentScopes.push({
        verificationOwnerType: 'PLATFORM' as const,
        verificationOwnerId: null,
        order: {
          event: {
            organizerId: null,
          },
        },
      });
    }

    if (paymentScopes.length === 0) {
      return [];
    }

    return this.prisma.payment.findMany({
      where: {
        status: 'SUBMITTED',
        OR: paymentScopes,
      },
      orderBy: { submittedAt: 'asc' },
      select: {
        id: true,
        status: true,
        amount: true,
        currency: true,
        provider: true,
        transactionReference: true,
        submittedAt: true,
        reviewDeadline: true,
        verificationOwnerType: true,
        receivingAccount: {
          select: {
            provider: true,
            accountHolderName: true,
            accountNumber: true,
          },
        },
        order: {
          select: {
            id: true,
            orderNumber: true,
            totalAmount: true,
            currency: true,
            customer: {
              select: {
                firstName: true,
                lastName: true,
                email: true,
              },
            },
            event: {
              select: {
                id: true,
                title: true,
                organizer: {
                  select: {
                    id: true,
                    name: true,
                  },
                },
              },
            },
            items: {
              select: {
                ticketName: true,
                quantity: true,
                unitPrice: true,
                lineTotal: true,
              },
            },
          },
        },
      },
    });
  }

  async getPaymentReports(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        status: true,
        roles: {
          select: {
            role: true,
          },
        },
        organizerMemberships: {
          where: {
            status: 'ACTIVE',
            role: { in: ['OWNER', 'PAYMENT_VERIFIER'] },
          },
          select: {
            organizerId: true,
          },
        },
      },
    });

    if (!user || user.status !== 'ACTIVE') {
      throw new ForbiddenException('Your account is not active.');
    }

    const platformRoles = user.roles.map((assignment) => assignment.role);
    const isPlatformAdmin = platformRoles.some((role) =>
      ['ADMIN', 'SUPER_ADMIN'].includes(role),
    );

    const organizerIds = user.organizerMemberships.map(
      (membership) => membership.organizerId,
    );

    if (!isPlatformAdmin && organizerIds.length === 0) {
      throw new ForbiddenException(
        'You are not authorized to view payment reports.',
      );
    }

    const payments = await this.prisma.payment.findMany({
      where: {
        verificationOwnerType: 'ORGANIZER',
        ...(isPlatformAdmin
          ? {}
          : {
              verificationOwnerId: { in: organizerIds },
              order: {
                event: {
                  organizerId: { in: organizerIds },
                },
              },
            }),
      },
      orderBy: {
        createdAt: 'desc',
      },
      select: {
        id: true,
        status: true,
        amount: true,
        currency: true,
        provider: true,
        transactionReference: true,
        submittedAt: true,
        reviewedAt: true,
        rejectionReason: true,
        verificationOwnerType: true,
        order: {
          select: {
            orderNumber: true,
            event: {
              select: {
                title: true,
                organizer: {
                  select: {
                    name: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    const statusCounts: Record<string, number> = {};
    const currencyTotals = new Map<
      string,
      { currency: string; paymentCount: number; totalAmount: number }
    >();

    for (const payment of payments) {
      statusCounts[payment.status] = (statusCounts[payment.status] ?? 0) + 1;

      const current = currencyTotals.get(payment.currency) ?? {
        currency: payment.currency,
        paymentCount: 0,
        totalAmount: 0,
      };

      current.paymentCount += 1;
      current.totalAmount += Number(payment.amount);
      currencyTotals.set(payment.currency, current);
    }

    return {
      summary: {
        totalPayments: payments.length,
        byStatus: statusCounts,
        byCurrency: Array.from(currencyTotals.values()),
      },
      payments: payments.map((payment) => ({
        id: payment.id,
        status: payment.status,
        amount: Number(payment.amount),
        currency: payment.currency,
        provider: payment.provider,
        transactionReference: payment.transactionReference,
        submittedAt: payment.submittedAt,
        reviewedAt: payment.reviewedAt,
        rejectionReason: payment.rejectionReason,
        verificationOwnerType: payment.verificationOwnerType,
        orderNumber: payment.order.orderNumber,
        eventTitle: payment.order.event.title,
        organizerName: payment.order.event.organizer?.name ?? null,
      })),
    };
  }
  async submitPayment(
    orderId: string,
    customerId: string,
    dto: SubmitPaymentDto,
    file: PaymentProofUpload,
  ) {
    if (!file?.buffer || file.buffer.length === 0) {
      throw new BadRequestException('A payment proof image is required.');
    }

    const receivingAccountId = dto.receivingAccountId.trim();
    const transactionReference = dto.transactionReference.trim();

    if (!receivingAccountId || !transactionReference) {
      throw new BadRequestException(
        'Receiving account and transaction reference are required.',
      );
    }

    const now = new Date();

    const order = await this.prisma.order.findFirst({
      where: {
        id: orderId,
        customerId,
      },
      include: {
        event: {
          select: {
            id: true,
            organizerId: true,
          },
        },
        payment: {
          select: {
            id: true,
          },
        },
      },
    });

    if (!order) {
      throw new NotFoundException('Order not found.');
    }

    if (order.payment) {
      throw new ConflictException(
        'A payment has already been submitted for this order.',
      );
    }

    if (order.status !== 'PENDING_PAYMENT') {
      throw new ConflictException('This order is not awaiting payment.');
    }

    if (
      order.initialHoldExpiresAt <= now ||
      order.reservationExpiresAt <= now
    ) {
      throw new ConflictException(
        'The payment reservation has expired. Please create a new order.',
      );
    }

    const isOrganizerEvent = order.event.organizerId !== null;

    const account = await this.prisma.receivingAccount.findFirst({
      where: {
        id: receivingAccountId,
        isActive: true,
        ...(isOrganizerEvent
          ? {
              ownerType: 'ORGANIZER',
              organizerId: order.event.organizerId,
            }
          : {
              ownerType: 'PLATFORM',
              organizerId: null,
            }),
      },
      select: {
        id: true,
        provider: true,
      },
    });

    if (!account) {
      throw new BadRequestException(
        'The selected receiving account is not active or does not belong to this event.',
      );
    }

    const uploaded = await this.storage.uploadPaymentProof(file.buffer);
    const submittedAt = new Date();
    const reviewDeadline = new Date(
      submittedAt.getTime() + PAYMENT_REVIEW_HOURS * 60 * 60 * 1000,
    );

    try {
      const result = await this.prisma.$transaction(async (tx) => {
        const activeAccount = await tx.receivingAccount.findFirst({
          where: {
            id: account.id,
            isActive: true,
            ...(isOrganizerEvent
              ? {
                  ownerType: 'ORGANIZER',
                  organizerId: order.event.organizerId,
                }
              : {
                  ownerType: 'PLATFORM',
                  organizerId: null,
                }),
          },
          select: {
            id: true,
            provider: true,
          },
        });

        if (!activeAccount) {
          throw new BadRequestException(
            'The selected receiving account is no longer active or valid for this event.',
          );
        }

        const updated = await tx.order.updateMany({
          where: {
            id: orderId,
            customerId,
            status: 'PENDING_PAYMENT',
            initialHoldExpiresAt: { gt: submittedAt },
            reservationExpiresAt: { gt: submittedAt },
            payment: {
              is: null,
            },
          },
          data: {
            status: 'PAYMENT_SUBMITTED',
            paymentSubmittedAt: submittedAt,
            reservationExpiresAt: reviewDeadline,
          },
        });

        if (updated.count !== 1) {
          throw new ConflictException(
            'The order is no longer eligible for payment submission. Please check its status and reservation.',
          );
        }

        const payment = await tx.payment.create({
          data: {
            orderId,
            receivingAccountId: activeAccount.id,
            status: 'SUBMITTED',
            amount: order.totalAmount,
            currency: order.currency,
            provider: activeAccount.provider,
            transactionReference,
            referenceScope: activeAccount.id,
            proofStorageKey: uploaded.storageKey,
            submittedAt,
            reviewDeadline,
            verificationOwnerType: isOrganizerEvent
              ? 'ORGANIZER'
              : 'PLATFORM',
            verificationOwnerId: order.event.organizerId,
          },
          select: {
            id: true,
            status: true,
            amount: true,
            currency: true,
            provider: true,
            transactionReference: true,
            submittedAt: true,
            reviewDeadline: true,
            verificationOwnerType: true,
          },
        });

        return {
          orderId,
          orderStatus: 'PAYMENT_SUBMITTED',
          reservationExpiresAt: reviewDeadline,
          payment,
        };
      });

      return {
        message:
          'Payment proof submitted successfully. Your payment is awaiting verification.',
        ...result,
      };
    } catch (error: unknown) {
      try {
        await this.storage.deletePrivateObject(uploaded.storageKey);
      } catch (cleanupError: unknown) {
        this.logger.warn(
          'Could not remove the payment proof after payment submission failed.',
          cleanupError instanceof Error ? cleanupError.message : undefined,
        );
      }

      const errorCode =
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        typeof error.code === 'string'
          ? error.code
          : undefined;

      if (errorCode === 'P2002') {
        throw new ConflictException(
          'This transaction reference has already been used for the selected receiving account, or this order already has a payment.',
        );
      }

      throw error;
    }
  }

  private async authorizePaymentReviewer(
    paymentId: string,
    userId: string,
  ) {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: {
        order: {
          select: {
            id: true,
            eventId: true,
            status: true,
            reservationExpiresAt: true,
            event: {
              select: {
                organizerId: true,
              },
            },
            items: {
              select: {
                id: true,
                ticketTypeId: true,
                quantity: true,
              },
            },
          },
        },
      },
    });

    if (!payment) {
      throw new NotFoundException('Payment not found.');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        status: true,
        roles: {
          select: {
            role: true,
          },
        },
        organizerMemberships: {
          where: {
            status: 'ACTIVE',
          },
          select: {
            organizerId: true,
            role: true,
          },
        },
      },
    });

    if (!user || user.status !== 'ACTIVE') {
      throw new ForbiddenException('Your account is not active.');
    }

    if (payment.verificationOwnerType === 'ORGANIZER') {
      const organizerId = payment.verificationOwnerId;

      if (
        !organizerId ||
        payment.order.event.organizerId !== organizerId
      ) {
        throw new ForbiddenException(
          'Payment ownership information is invalid.',
        );
      }

      const membership = user.organizerMemberships.find(
        (item) => item.organizerId === organizerId,
      );

      if (
        !membership ||
        !['OWNER', 'PAYMENT_VERIFIER'].includes(membership.role)
      ) {
        throw new ForbiddenException(
          'Only the organizer owner or an assigned payment verifier can review this payment.',
        );
      }
    } else if (payment.verificationOwnerType === 'PLATFORM') {
      if (
        payment.verificationOwnerId !== null ||
        payment.order.event.organizerId !== null
      ) {
        throw new ForbiddenException(
          'Payment ownership information is invalid.',
        );
      }

      const platformRoles = user.roles.map((assignment) => assignment.role);
      const allowed = platformRoles.some((role) =>
        ['ADMIN', 'SUPER_ADMIN', 'PAYMENT_VERIFIER'].includes(role),
      );

      if (!allowed) {
        throw new ForbiddenException(
          'You are not authorized to review platform-owned payments.',
        );
      }
    } else {
      throw new ForbiddenException(
        'This payment has no valid verification owner.',
      );
    }

    return payment;
  }

  async getPaymentProof(paymentId: string, userId: string) {
    const payment = await this.authorizePaymentReviewer(paymentId, userId);

    if (!payment.proofStorageKey) {
      throw new NotFoundException('Payment proof is not available.');
    }

    const url = await this.storage.createPrivateDownloadUrl(
      payment.proofStorageKey,
    );

    return {
      paymentId: payment.id,
      proofUrl: url,
      expiresInSeconds: 60,
    };
  }

  private getQrTokenSecret(): string {
    const secret = process.env.TICKET_QR_SECRET;

    if (!secret || secret.length < 40) {
      throw new Error(
        'TICKET_QR_SECRET is missing or invalid. Configure the ticket QR secret before approving payments.',
      );
    }

    return secret;
  }

  private createTicketCredentials(ticketId: string, secret: string) {
    const qrToken = createHmac('sha256', secret)
      .update(`${QR_TOKEN_PREFIX}${ticketId}`)
      .digest('base64url');

    const qrTokenHash = createHash('sha256')
      .update(qrToken)
      .digest('hex');

    return {
      qrToken,
      qrTokenHash,
    };
  }

  async approvePayment(paymentId: string, reviewerId: string) {
    const authorizedPayment = await this.authorizePaymentReviewer(
      paymentId,
      reviewerId,
    );

    if (authorizedPayment.status !== 'SUBMITTED') {
      throw new ConflictException(
        'Only submitted payments can be approved.',
      );
    }

    const qrSecret = this.getQrTokenSecret();
    const now = new Date();

    const result = await this.prisma.$transaction(async (tx) => {
      const paymentUpdate = await tx.payment.updateMany({
        where: {
          id: paymentId,
          status: 'SUBMITTED',
          reviewDeadline: { gt: now },
          order: {
            is: {
              status: 'PAYMENT_SUBMITTED',
              reservationExpiresAt: { gt: now },
            },
          },
        },
        data: {
          status: 'APPROVED',
          reviewedById: reviewerId,
          reviewedAt: now,
          rejectionReason: null,
        },
      });

      if (paymentUpdate.count !== 1) {
        throw new ConflictException(
          'This payment is no longer eligible for approval. It may have expired or already been reviewed.',
        );
      }

      const orderUpdate = await tx.order.updateMany({
        where: {
          id: authorizedPayment.order.id,
          status: 'PAYMENT_SUBMITTED',
          reservationExpiresAt: { gt: now },
        },
        data: {
          status: 'PAID',
        },
      });

      if (orderUpdate.count !== 1) {
        throw new ConflictException(
          'The order reservation is no longer valid for approval.',
        );
      }

      const issuedTickets: Array<{
        id: string;
        ticketCode: string;
        orderItemId: string;
        ticketTypeId: string;
      }> = [];

      for (const item of authorizedPayment.order.items) {
        const inventoryUpdate = await tx.ticketType.updateMany({
          where: {
            id: item.ticketTypeId,
            eventId: authorizedPayment.order.eventId,
            reservedQuantity: { gte: item.quantity },
          },
          data: {
            reservedQuantity: { decrement: item.quantity },
            soldQuantity: { increment: item.quantity },
          },
        });

        if (inventoryUpdate.count !== 1) {
          throw new ConflictException(
            'Reserved ticket inventory could not be confirmed. Approval was cancelled.',
          );
        }

        for (let index = 0; index < item.quantity; index += 1) {
          const ticketId = randomUUID();
          const ticketCode = `ELR-${randomBytes(8).toString('hex').toUpperCase()}`;
          const credentials = this.createTicketCredentials(
            ticketId,
            qrSecret,
          );

          const ticket = await tx.ticket.create({
            data: {
              id: ticketId,
              orderId: authorizedPayment.order.id,
              orderItemId: item.id,
              ticketTypeId: item.ticketTypeId,
              eventId: authorizedPayment.order.eventId,
              ticketCode,
              qrTokenHash: credentials.qrTokenHash,
              status: 'ACTIVE',
            },
            select: {
              id: true,
              ticketCode: true,
              orderItemId: true,
              ticketTypeId: true,
            },
          });

          issuedTickets.push(ticket);
        }
      }

      return {
        paymentId,
        paymentStatus: 'APPROVED',
        orderId: authorizedPayment.order.id,
        orderStatus: 'PAID',
        ticketsIssued: issuedTickets.length,
        tickets: issuedTickets,
        reviewedAt: now,
      };
    });

    return {
      message: 'Payment approved and tickets issued successfully.',
      ...result,
    };
  }

  async rejectPayment(
    paymentId: string,
    reviewerId: string,
    reason: string,
  ) {
    const normalizedReason = reason?.trim();

    if (!normalizedReason || normalizedReason.length > 500) {
      throw new BadRequestException(
        'A rejection reason between 1 and 500 characters is required.',
      );
    }

    const authorizedPayment = await this.authorizePaymentReviewer(
      paymentId,
      reviewerId,
    );

    if (authorizedPayment.status !== 'SUBMITTED') {
      throw new ConflictException(
        'Only submitted payments can be rejected.',
      );
    }

    const now = new Date();

    const result = await this.prisma.$transaction(async (tx) => {
      const paymentUpdate = await tx.payment.updateMany({
        where: {
          id: paymentId,
          status: 'SUBMITTED',
          reviewDeadline: { gt: now },
          order: {
            is: {
              status: 'PAYMENT_SUBMITTED',
              reservationExpiresAt: { gt: now },
            },
          },
        },
        data: {
          status: 'REJECTED',
          reviewedById: reviewerId,
          reviewedAt: now,
          rejectionReason: normalizedReason,
        },
      });

      if (paymentUpdate.count !== 1) {
        throw new ConflictException(
          'This payment is no longer eligible for rejection. It may have expired or already been reviewed.',
        );
      }

      const orderUpdate = await tx.order.updateMany({
        where: {
          id: authorizedPayment.order.id,
          status: 'PAYMENT_SUBMITTED',
          reservationExpiresAt: { gt: now },
        },
        data: {
          status: 'PAYMENT_REJECTED',
        },
      });

      if (orderUpdate.count !== 1) {
        throw new ConflictException(
          'The order reservation is no longer valid for rejection.',
        );
      }

      for (const item of authorizedPayment.order.items) {
        const inventoryUpdate = await tx.ticketType.updateMany({
          where: {
            id: item.ticketTypeId,
            eventId: authorizedPayment.order.eventId,
            reservedQuantity: { gte: item.quantity },
          },
          data: {
            reservedQuantity: { decrement: item.quantity },
          },
        });

        if (inventoryUpdate.count !== 1) {
          throw new ConflictException(
            'Reserved ticket inventory could not be released. Rejection was cancelled.',
          );
        }
      }

      return {
        paymentId,
        paymentStatus: 'REJECTED',
        orderId: authorizedPayment.order.id,
        orderStatus: 'PAYMENT_REJECTED',
        rejectionReason: normalizedReason,
        reviewedAt: now,
      };
    });

    return {
      message:
        'Payment rejected and reserved ticket inventory released. The customer must create a new order.',
      ...result,
    };
  }
}
