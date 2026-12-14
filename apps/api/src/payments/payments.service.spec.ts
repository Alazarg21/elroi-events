import {
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service.js';
import { SupabaseStorageService } from '../storage/supabase-storage.service.js';
import {
  PaymentProofUpload,
  PaymentsService,
} from './payments.service.js';

describe('PaymentsService', () => {
  let paymentsService: PaymentsService;

  const payment = {
    id: 'payment-1',
    status: 'SUBMITTED',
    amount: '25.00',
    currency: 'ETB',
    provider: 'Bank',
    transactionReference: 'txn-123',
    submittedAt: new Date(),
    reviewDeadline: new Date(),
    verificationOwnerType: 'PLATFORM',
  };

  const tx = {
    receivingAccount: {
      findFirst: vi.fn(),
    },
    payment: {
      create: vi.fn(),
      updateMany: vi.fn(),
    },
    order: {
      updateMany: vi.fn(),
    },
    ticketType: {
      updateMany: vi.fn(),
    },
    ticket: {
      create: vi.fn(),
    },
  };

  const prisma = {
    order: {
      findFirst: vi.fn(),
    },
    receivingAccount: {
      findFirst: vi.fn(),
    },
    payment: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
    },
    user: {
      findUnique: vi.fn(),
    },
    $transaction: vi.fn(),
  };

  const storage = {
    uploadPaymentProof: vi.fn(),
    deletePrivateObject: vi.fn(),
    createPrivateDownloadUrl: vi.fn(),
  };

  const file = {
    buffer: Buffer.from('proof'),
  } satisfies PaymentProofUpload;

  const dto = {
    receivingAccountId: 'account-1',
    transactionReference: 'txn-123',
  };

  beforeEach(async () => {
    vi.unstubAllEnvs();
    prisma.order.findFirst.mockReset().mockResolvedValue({
      id: 'order-1',
      status: 'PENDING_PAYMENT',
      totalAmount: '25.00',
      currency: 'ETB',
      initialHoldExpiresAt: new Date(Date.now() + 60_000),
      reservationExpiresAt: new Date(Date.now() + 60_000),
      event: {
        id: 'event-1',
        organizerId: null,
      },
      payment: null,
    });
    prisma.receivingAccount.findFirst.mockReset().mockResolvedValue({
      id: 'account-1',
      provider: 'Bank',
    });
    tx.receivingAccount.findFirst.mockReset().mockResolvedValue({
      id: 'account-1',
      provider: 'Bank',
    });
    tx.payment.updateMany.mockReset().mockResolvedValue({ count: 1 });
    tx.order.updateMany.mockReset().mockResolvedValue({ count: 1 });
    tx.payment.create.mockReset().mockResolvedValue(payment);
    tx.ticketType.updateMany.mockReset().mockResolvedValue({ count: 1 });
    tx.ticket.create.mockReset().mockImplementation(({ data }) => ({
      id: data.id,
      ticketCode: data.ticketCode,
      orderItemId: data.orderItemId,
      ticketTypeId: data.ticketTypeId,
    }));
    prisma.payment.findUnique.mockReset();
    prisma.payment.findMany.mockReset();
    prisma.user.findUnique.mockReset();
    prisma.$transaction.mockReset().mockImplementation((callback) =>
      callback(tx),
    );
    storage.uploadPaymentProof.mockReset().mockResolvedValue({
      storageKey: 'payment-proofs/abc-123.jpg',
      mimeType: 'image/jpeg',
      size: 5,
    });
    storage.deletePrivateObject.mockReset().mockResolvedValue(undefined);
    storage.createPrivateDownloadUrl
      .mockReset()
      .mockResolvedValue('https://signed.example/proof');

    const app: TestingModule = await Test.createTestingModule({
      providers: [
        PaymentsService,
        { provide: PrismaService, useValue: prisma },
        { provide: SupabaseStorageService, useValue: storage },
      ],
    }).compile();

    paymentsService = app.get<PaymentsService>(PaymentsService);
  });

  it('submits proof against a platform receiving account in a transaction', async () => {
    const result = await paymentsService.submitPayment(
      'order-1',
      'customer-1',
      dto,
      file,
    );

    expect(prisma.order.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'order-1', customerId: 'customer-1' },
      }),
    );
    expect(tx.order.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: 'order-1',
          customerId: 'customer-1',
          status: 'PENDING_PAYMENT',
          payment: { is: null },
        }),
        data: expect.objectContaining({
          status: 'PAYMENT_SUBMITTED',
        }),
      }),
    );
    expect(tx.payment.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          orderId: 'order-1',
          receivingAccountId: 'account-1',
          status: 'SUBMITTED',
          verificationOwnerType: 'PLATFORM',
          verificationOwnerId: null,
          proofStorageKey: 'payment-proofs/abc-123.jpg',
        }),
      }),
    );
    expect(result).toMatchObject({
      message: expect.stringContaining('submitted successfully'),
      orderId: 'order-1',
      orderStatus: 'PAYMENT_SUBMITTED',
    });
    expect(storage.deletePrivateObject).not.toHaveBeenCalled();
  });

  it('rejects a receiving account that does not match the event owner', async () => {
    prisma.receivingAccount.findFirst.mockResolvedValue(null);

    await expect(
      paymentsService.submitPayment('order-1', 'customer-1', dto, file),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(storage.uploadPaymentProof).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('cleans up the uploaded proof if transaction submission fails', async () => {
    tx.order.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      paymentsService.submitPayment('order-1', 'customer-1', dto, file),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(storage.deletePrivateObject).toHaveBeenCalledWith(
      'payment-proofs/abc-123.jpg',
    );
  });

  it('rejects empty proof files before database access', async () => {
    await expect(
      paymentsService.submitPayment(
        'order-1',
        'customer-1',
        dto,
        { buffer: Buffer.alloc(0) },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.order.findFirst).not.toHaveBeenCalled();
  });

  it('authorizes platform reviewers and returns a short-lived proof URL', async () => {
    prisma.payment.findUnique.mockResolvedValue({
      id: 'payment-1',
      proofStorageKey: 'payment-proofs/proof-123.jpg',
      verificationOwnerType: 'PLATFORM',
      verificationOwnerId: null,
      order: {
        event: { organizerId: null },
      },
    });
    prisma.user.findUnique.mockResolvedValue({
      id: 'reviewer-1',
      status: 'ACTIVE',
      roles: [{ role: 'PAYMENT_VERIFIER' }],
      organizerMemberships: [],
    });
    await expect(
      paymentsService.getPaymentProof('payment-1', 'reviewer-1'),
    ).resolves.toEqual({
      paymentId: 'payment-1',
      proofUrl: 'https://signed.example/proof',
      expiresInSeconds: 60,
    });
  });

  it('approves payment and issues tickets while updating reserved inventory', async () => {
    vi.stubEnv('TICKET_QR_SECRET', 'a'.repeat(48));
    prisma.payment.findUnique.mockResolvedValue({
      id: 'payment-1',
      status: 'SUBMITTED',
      verificationOwnerType: 'PLATFORM',
      verificationOwnerId: null,
      order: {
        id: 'order-1',
        eventId: 'event-1',
        event: { organizerId: null },
        items: [
          {
            id: 'item-1',
            ticketTypeId: 'ticket-type-1',
            quantity: 2,
          },
        ],
      },
    });
    prisma.user.findUnique.mockResolvedValue({
      id: 'reviewer-1',
      status: 'ACTIVE',
      roles: [{ role: 'ADMIN' }],
      organizerMemberships: [],
    });

    const result = await paymentsService.approvePayment(
      'payment-1',
      'reviewer-1',
    );

    expect(tx.payment.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: 'payment-1',
          status: 'SUBMITTED',
        }),
        data: expect.objectContaining({
          status: 'APPROVED',
          reviewedById: 'reviewer-1',
        }),
      }),
    );
    expect(tx.order.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: 'order-1',
          status: 'PAYMENT_SUBMITTED',
        }),
        data: { status: 'PAID' },
      }),
    );
    expect(tx.ticketType.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: 'ticket-type-1',
          reservedQuantity: { gte: 2 },
        }),
        data: {
          reservedQuantity: { decrement: 2 },
          soldQuantity: { increment: 2 },
        },
      }),
    );
    expect(tx.ticket.create).toHaveBeenCalledTimes(2);
    expect(result).toMatchObject({
      paymentStatus: 'APPROVED',
      orderStatus: 'PAID',
      ticketsIssued: 2,
    });
    expect(result).not.toHaveProperty('tickets.0.qrToken');
  });

  it('rejects payment and releases reserved inventory', async () => {
    prisma.payment.findUnique.mockResolvedValue({
      id: 'payment-1',
      status: 'SUBMITTED',
      verificationOwnerType: 'PLATFORM',
      verificationOwnerId: null,
      order: {
        id: 'order-1',
        eventId: 'event-1',
        event: { organizerId: null },
        items: [
          {
            id: 'item-1',
            ticketTypeId: 'ticket-type-1',
            quantity: 2,
          },
        ],
      },
    });
    prisma.user.findUnique.mockResolvedValue({
      id: 'reviewer-1',
      status: 'ACTIVE',
      roles: [{ role: 'PAYMENT_VERIFIER' }],
      organizerMemberships: [],
    });

    const result = await paymentsService.rejectPayment(
      'payment-1',
      'reviewer-1',
      ' Invalid proof ',
    );

    expect(tx.payment.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          status: 'REJECTED',
          rejectionReason: 'Invalid proof',
        }),
      }),
    );
    expect(tx.order.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { status: 'PAYMENT_REJECTED' },
      }),
    );
    expect(tx.ticketType.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { reservedQuantity: { decrement: 2 } },
      }),
    );
    expect(result).toMatchObject({
      paymentStatus: 'REJECTED',
      orderStatus: 'PAYMENT_REJECTED',
      rejectionReason: 'Invalid proof',
    });
  });

  it('denies platform payment reviews to ordinary customers', async () => {
    prisma.payment.findUnique.mockResolvedValue({
      id: 'payment-1',
      verificationOwnerType: 'PLATFORM',
      verificationOwnerId: null,
      order: {
        event: { organizerId: null },
      },
    });
    prisma.user.findUnique.mockResolvedValue({
      id: 'customer-1',
      status: 'ACTIVE',
      roles: [{ role: 'CUSTOMER' }],
      organizerMemberships: [],
    });

    await expect(
      paymentsService.getPaymentProof('payment-1', 'customer-1'),
    ).rejects.toThrow('not authorized to review platform-owned payments');
    expect(storage.createPrivateDownloadUrl).not.toHaveBeenCalled();
  });

  it('allows platform admins to view organizer payment reports without sensitive data', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'admin-1',
      status: 'ACTIVE',
      roles: [{ role: 'SUPER_ADMIN' }],
      organizerMemberships: [],
    });

    prisma.payment.findMany.mockResolvedValue([
      {
        id: 'payment-report-1',
        status: 'APPROVED',
        amount: '250.00',
        currency: 'ETB',
        provider: 'Bank',
        transactionReference: 'txn-report-1',
        submittedAt: new Date('2026-12-10T10:00:00.000Z'),
        reviewedAt: new Date('2026-12-10T11:00:00.000Z'),
        rejectionReason: null,
        verificationOwnerType: 'ORGANIZER',
        proofStorageKey: 'private/proof.jpg',
        order: {
          orderNumber: 'ELR-REPORT-001',
          customer: { email: 'private@example.com' },
          event: {
            title: 'Test Concert',
            organizer: { name: 'Test Organizer' },
          },
        },
        receivingAccount: { accountNumber: '123456789' },
      },
    ]);

    const result = await paymentsService.getPaymentReports('admin-1');

    expect(prisma.payment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { verificationOwnerType: 'ORGANIZER' },
      }),
    );

    expect(result.summary).toEqual({
      totalPayments: 1,
      byStatus: { APPROVED: 1 },
      byCurrency: [
        { currency: 'ETB', paymentCount: 1, totalAmount: 250 },
      ],
    });

    expect(result.payments[0]).toMatchObject({
      id: 'payment-report-1',
      status: 'APPROVED',
      amount: 250,
      currency: 'ETB',
      orderNumber: 'ELR-REPORT-001',
      eventTitle: 'Test Concert',
      organizerName: 'Test Organizer',
    });

    expect(result.payments[0]).not.toHaveProperty('proofStorageKey');
    expect(result.payments[0]).not.toHaveProperty('customer');
    expect(result.payments[0]).not.toHaveProperty('receivingAccount');
  });

  it('limits organizer owners to their own organizer payment reports', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'owner-1',
      status: 'ACTIVE',
      roles: [],
      organizerMemberships: [{ organizerId: 'organizer-1' }],
    });

    prisma.payment.findMany.mockResolvedValue([]);

    await paymentsService.getPaymentReports('owner-1');

    expect(prisma.payment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          verificationOwnerType: 'ORGANIZER',
          verificationOwnerId: { in: ['organizer-1'] },
          order: {
            event: {
              organizerId: { in: ['organizer-1'] },
            },
          },
        },
      }),
    );
  });

  it('allows active organizer payment verifiers to view their organizer reports', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'verifier-1',
      status: 'ACTIVE',
      roles: [],
      organizerMemberships: [{ organizerId: 'organizer-2' }],
    });

    prisma.payment.findMany.mockResolvedValue([]);

    await expect(
      paymentsService.getPaymentReports('verifier-1'),
    ).resolves.toMatchObject({
      summary: { totalPayments: 0 },
      payments: [],
    });

    expect(prisma.payment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          verificationOwnerId: { in: ['organizer-2'] },
        }),
      }),
    );
  });

  it('denies managers and customers access to payment reports', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'manager-1',
      status: 'ACTIVE',
      roles: [{ role: 'CUSTOMER' }],
      organizerMemberships: [],
    });

    await expect(
      paymentsService.getPaymentReports('manager-1'),
    ).rejects.toThrow('not authorized to view payment reports');

    expect(prisma.payment.findMany).not.toHaveBeenCalled();
  });

  it('denies inactive users access to payment reports', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'inactive-1',
      status: 'DEACTIVATED',
      roles: [{ role: 'SUPER_ADMIN' }],
      organizerMemberships: [],
    });

    await expect(
      paymentsService.getPaymentReports('inactive-1'),
    ).rejects.toThrow('Your account is not active.');

    expect(prisma.payment.findMany).not.toHaveBeenCalled();
  });
  it('lists submitted payments only for active organizer memberships', async () => {
    const memberships = [
      { organizerId: 'organizer-1' },
      { organizerId: 'organizer-2' },
    ];
    const payments = [{ id: 'payment-1' }];

    prisma.user.findUnique.mockResolvedValue({
      id: 'reviewer-1',
      status: 'ACTIVE',
      roles: [],
      organizerMemberships: memberships,
    });
    prisma.payment.findMany.mockResolvedValue(payments);

    await expect(
      paymentsService.findPendingOrganizerPayments('reviewer-1'),
    ).resolves.toBe(payments);

    expect(prisma.payment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          status: 'SUBMITTED',
          OR: [
            {
              verificationOwnerType: 'ORGANIZER',
              verificationOwnerId: { in: ['organizer-1', 'organizer-2'] },
              order: {
                event: {
                  organizerId: { in: ['organizer-1', 'organizer-2'] },
                },
              },
            },
          ],
        },
        orderBy: { submittedAt: 'asc' },
      }),
    );
  });

  it.each(['SUPER_ADMIN', 'ADMIN', 'PAYMENT_VERIFIER'])(
    'lists platform payments for global role %s',
    async (role) => {
      const payments = [{ id: 'platform-payment-1' }];

      prisma.user.findUnique.mockResolvedValue({
        id: 'platform-reviewer',
        status: 'ACTIVE',
        roles: [{ role }],
        organizerMemberships: [],
      });
      prisma.payment.findMany.mockResolvedValue(payments);

      await expect(
        paymentsService.findPendingOrganizerPayments('platform-reviewer'),
      ).resolves.toBe(payments);

      expect(prisma.payment.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            status: 'SUBMITTED',
            OR: [
              {
                verificationOwnerType: 'PLATFORM',
                verificationOwnerId: null,
                order: {
                  event: {
                    organizerId: null,
                  },
                },
              },
            ],
          },
        }),
      );
    },
  );

  it('returns both platform and authorized organizer payments for a reviewer with both permissions', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'reviewer-1',
      status: 'ACTIVE',
      roles: [{ role: 'PAYMENT_VERIFIER' }],
      organizerMemberships: [{ organizerId: 'organizer-1' }],
    });
    prisma.payment.findMany.mockResolvedValue([]);

    await paymentsService.findPendingOrganizerPayments('reviewer-1');

    expect(prisma.payment.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          status: 'SUBMITTED',
          OR: [
            {
              verificationOwnerType: 'ORGANIZER',
              verificationOwnerId: { in: ['organizer-1'] },
              order: {
                event: {
                  organizerId: { in: ['organizer-1'] },
                },
              },
            },
            {
              verificationOwnerType: 'PLATFORM',
              verificationOwnerId: null,
              order: {
                event: {
                  organizerId: null,
                },
              },
            },
          ],
        },
      }),
    );
  });

  it('returns an empty list without querying payments when there are no eligible permissions', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'reviewer-1',
      status: 'ACTIVE',
      roles: [{ role: 'CUSTOMER' }],
      organizerMemberships: [],
    });

    await expect(
      paymentsService.findPendingOrganizerPayments('reviewer-1'),
    ).resolves.toEqual([]);
    expect(prisma.payment.findMany).not.toHaveBeenCalled();
  });

  it('rejects inactive users from the pending payment listing', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'reviewer-1',
      status: 'DEACTIVATED',
      roles: [],
      organizerMemberships: [],
    });

    await expect(
      paymentsService.findPendingOrganizerPayments('reviewer-1'),
    ).rejects.toThrow('Your account is not active.');
    expect(prisma.payment.findMany).not.toHaveBeenCalled();
  });
});
