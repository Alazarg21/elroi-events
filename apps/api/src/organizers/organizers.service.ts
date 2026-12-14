import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateOrganizerDto } from './dto/create-organizer.dto.js';
import { AddOrganizerMemberDto } from './dto/add-organizer-member.dto.js';
import { UpdateOrganizerMemberDto } from './dto/update-organizer-member.dto.js';

@Injectable()
export class OrganizersService {
  constructor(private readonly prisma: PrismaService) {}

  private isPlatformAdmin(roles: string[]): boolean {
    return roles.some((role) => ['ADMIN', 'SUPER_ADMIN'].includes(role));
  }

  private createSlug(name: string): string {
    const base =
      name
        .normalize('NFKD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 80) || 'organizer';

    return `${base}-${randomUUID().slice(0, 8)}`;
  }

  async create(userId: string, dto: CreateOrganizerDto) {
    if (typeof dto.name !== 'string') {
      throw new BadRequestException('Organizer name is required.');
    }

    const name = dto.name.trim();

    if (name.length < 2) {
      throw new BadRequestException(
        'Organizer name must contain at least 2 characters.',
      );
    }

    const organizer = await this.prisma.$transaction(async (tx) => {
      return tx.organizer.create({
        data: {
          name,
          slug: this.createSlug(name),
          description: dto.description?.trim() || null,
          email: dto.email?.trim().toLowerCase() || null,
          phone: dto.phone?.trim() || null,
          status: 'PENDING',
          members: {
            create: {
              userId,
              role: 'OWNER',
              status: 'ACTIVE',
            },
          },
        },
        include: {
          members: {
            select: {
              id: true,
              role: true,
              status: true,
            },
          },
        },
      });
    });

    return {
      message: 'Organizer application submitted successfully.',
      organizer,
    };
  }

  async getDashboard(organizerId: string, userId: string) {
    const organizer = await this.prisma.organizer.findUnique({
      where: { id: organizerId },
      select: {
        id: true,
        name: true,
        status: true,
        members: {
          where: {
            userId,
            status: 'ACTIVE',
          },
          select: {
            role: true,
          },
        },
      },
    });

    if (!organizer) {
      throw new NotFoundException('Organizer not found.');
    }

    const membership = organizer.members[0];

    if (
      !membership ||
      !['OWNER', 'MANAGER', 'PAYMENT_VERIFIER'].includes(
        membership.role,
      )
    ) {
      throw new ForbiddenException(
        'You do not have access to this organizer dashboard.',
      );
    }

    if (organizer.status !== 'VERIFIED') {
      throw new ForbiddenException(
        'Only verified organizers can access the dashboard.',
      );
    }

    const canViewFinancials = ['OWNER', 'PAYMENT_VERIFIER'].includes(
      membership.role,
    );

    const [
      totalEvents,
      draftEvents,
      pendingApprovalEvents,
      approvedEvents,
      publishedEvents,
      rejectedEvents,
      ticketSales,
      revenue,
    ] = await Promise.all([
      this.prisma.event.count({
        where: { organizerId },
      }),
      this.prisma.event.count({
        where: { organizerId, status: 'DRAFT' },
      }),
      this.prisma.event.count({
        where: { organizerId, status: 'PENDING_APPROVAL' },
      }),
      this.prisma.event.count({
        where: { organizerId, status: 'APPROVED' },
      }),
      this.prisma.event.count({
        where: { organizerId, status: 'PUBLISHED' },
      }),
      this.prisma.event.count({
        where: { organizerId, status: 'REJECTED' },
      }),
      this.prisma.ticketType.aggregate({
        where: {
          event: { organizerId },
        },
        _sum: {
          soldQuantity: true,
        },
      }),
      canViewFinancials
        ? this.prisma.order.aggregate({
            where: {
              status: 'PAID',
              event: { organizerId },
            },
            _sum: {
              totalAmount: true,
            },
          })
        : Promise.resolve(null),
    ]);

    return {
      organizer: {
        id: organizer.id,
        name: organizer.name,
        status: organizer.status,
      },
      permissions: {
        role: membership.role,
        canManageEvents: ['OWNER', 'MANAGER'].includes(
          membership.role,
        ),
        canViewFinancials,
      },
      statistics: {
        totalEvents,
        eventsByStatus: {
          draft: draftEvents,
          pendingApproval: pendingApprovalEvents,
          approved: approvedEvents,
          published: publishedEvents,
          rejected: rejectedEvents,
        },
        ticketsSold: ticketSales._sum.soldQuantity ?? 0,
        confirmedRevenue: canViewFinancials
          ? Number(revenue?._sum.totalAmount ?? 0)
          : null,
        currency: 'ETB',
      },
    };
  }

  async findMine(userId: string) {
    return this.prisma.organizer.findMany({
      where: {
        members: {
          some: {
            userId,
            status: 'ACTIVE',
          },
        },
      },
      include: {
        members: {
          select: {
            id: true,
            role: true,
            status: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async findAll() {
    return this.prisma.organizer.findMany({
      include: {
        members: {
          select: {
            id: true,
            role: true,
            status: true,
            user: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
                phone: true,
              },
            },
          },
        },
        reviewedBy: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async findOne(organizerId: string, userId: string, roles: string[]) {
    const organizer = await this.prisma.organizer.findUnique({
      where: { id: organizerId },
      include: {
        members: {
          select: {
            id: true,
            role: true,
            status: true,
            userId: true,
          },
        },
        reviewedBy: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
          },
        },
      },
    });

    if (!organizer) {
      throw new NotFoundException('Organizer not found.');
    }

    const isMember = organizer.members.some(
      (member) => member.userId === userId && member.status === 'ACTIVE',
    );

    if (!isMember && !this.isPlatformAdmin(roles)) {
      throw new ForbiddenException(
        'You do not have access to this organizer.',
      );
    }

    return organizer;
  }

  async approve(organizerId: string, reviewerId: string) {
    const result = await this.prisma.organizer.updateMany({
      where: {
        id: organizerId,
        status: {
          in: ['PENDING', 'UNDER_REVIEW'],
        },
      },
      data: {
        status: 'VERIFIED',
        reviewedById: reviewerId,
        reviewedAt: new Date(),
        rejectionReason: null,
      },
    });

    if (result.count === 0) {
      const existing = await this.prisma.organizer.findUnique({
        where: { id: organizerId },
        select: { id: true, status: true },
      });

      if (!existing) {
        throw new NotFoundException('Organizer not found.');
      }

      throw new ConflictException(
        `This organizer cannot be approved from its current status: ${existing.status}.`,
      );
    }

    return {
      message: 'Organizer approved successfully.',
      organizer: await this.prisma.organizer.findUnique({
        where: { id: organizerId },
      }),
    };
  }

  async reject(organizerId: string, reviewerId: string, reason: string) {
    if (typeof reason !== 'string') {
      throw new BadRequestException('A rejection reason is required.');
    }

    const rejectionReason = reason.trim();

    if (!rejectionReason) {
      throw new BadRequestException('A rejection reason is required.');
    }

    const result = await this.prisma.organizer.updateMany({
      where: {
        id: organizerId,
        status: {
          in: ['PENDING', 'UNDER_REVIEW'],
        },
      },
      data: {
        status: 'REJECTED',
        reviewedById: reviewerId,
        reviewedAt: new Date(),
        rejectionReason,
      },
    });

    if (result.count === 0) {
      const existing = await this.prisma.organizer.findUnique({
        where: { id: organizerId },
        select: { id: true, status: true },
      });

      if (!existing) {
        throw new NotFoundException('Organizer not found.');
      }

      throw new ConflictException(
        `This organizer cannot be rejected from its current status: ${existing.status}.`,
      );
    }

    return {
      message: 'Organizer application rejected.',
      organizer: await this.prisma.organizer.findUnique({
        where: { id: organizerId },
      }),
    };
  }

  private async authorizeOrganizerOwner(
    organizerId: string,
    userId: string,
  ): Promise<void> {
    const organizer = await this.prisma.organizer.findUnique({
      where: { id: organizerId },
      select: { id: true },
    });

    if (!organizer) {
      throw new NotFoundException('Organizer not found.');
    }

    const membership = await this.prisma.organizerMember.findFirst({
      where: {
        organizerId,
        userId,
        role: 'OWNER',
        status: 'ACTIVE',
      },
      select: { id: true },
    });

    if (!membership) {
      throw new ForbiddenException(
        'Only an active organizer owner can manage team members.',
      );
    }
  }

  async findOrganizerMembers(
    organizerId: string,
    ownerUserId: string,
  ) {
    await this.authorizeOrganizerOwner(organizerId, ownerUserId);

    return this.prisma.organizerMember.findMany({
      where: { organizerId },
      select: {
        id: true,
        role: true,
        status: true,
        createdAt: true,
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            phone: true,
            status: true,
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  async addOrganizerMember(
    organizerId: string,
    ownerUserId: string,
    dto: AddOrganizerMemberDto,
  ) {
    await this.authorizeOrganizerOwner(organizerId, ownerUserId);

    const email = dto.email.trim().toLowerCase();

    const user = await this.prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        status: true,
      },
    });

    if (!user) {
      throw new NotFoundException(
        'No registered user was found with that email address.',
      );
    }

    if (user.status !== 'ACTIVE') {
      throw new BadRequestException(
        'This user account is not active.',
      );
    }

    const existingMembership =
      await this.prisma.organizerMember.findFirst({
        where: {
          organizerId,
          userId: user.id,
        },
        select: {
          id: true,
          role: true,
          status: true,
        },
      });

    if (existingMembership?.status === 'ACTIVE') {
      throw new ConflictException(
        'This user is already an active member of the organizer team.',
      );
    }

    if (existingMembership) {
      return this.prisma.organizerMember.update({
        where: { id: existingMembership.id },
        data: {
          role: dto.role,
          status: 'ACTIVE',
        },
        select: {
          id: true,
          role: true,
          status: true,
          createdAt: true,
          user: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
              phone: true,
              status: true,
            },
          },
        },
      });
    }

    return this.prisma.organizerMember.create({
      data: {
        organizerId,
        userId: user.id,
        role: dto.role,
        status: 'ACTIVE',
      },
      select: {
        id: true,
        role: true,
        status: true,
        createdAt: true,
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            phone: true,
            status: true,
          },
        },
      },
    });
  }

  async updateOrganizerMemberRole(
    organizerId: string,
    memberId: string,
    ownerUserId: string,
    dto: UpdateOrganizerMemberDto,
  ) {
    await this.authorizeOrganizerOwner(organizerId, ownerUserId);

    const membership = await this.prisma.organizerMember.findFirst({
      where: {
        id: memberId,
        organizerId,
      },
      select: {
        id: true,
        userId: true,
        role: true,
      },
    });

    if (!membership) {
      throw new NotFoundException('Organizer team member not found.');
    }

    if (membership.role === 'OWNER' || membership.userId === ownerUserId) {
      throw new ForbiddenException(
        'The organizer owner role cannot be changed here.',
      );
    }

    return this.prisma.organizerMember.update({
      where: { id: memberId },
      data: { role: dto.role },
      select: {
        id: true,
        role: true,
        status: true,
        createdAt: true,
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            phone: true,
            status: true,
          },
        },
      },
    });
  }

  async deactivateOrganizerMember(
    organizerId: string,
    memberId: string,
    ownerUserId: string,
  ) {
    await this.authorizeOrganizerOwner(organizerId, ownerUserId);

    const membership = await this.prisma.organizerMember.findFirst({
      where: {
        id: memberId,
        organizerId,
      },
      select: {
        id: true,
        userId: true,
        role: true,
        status: true,
      },
    });

    if (!membership) {
      throw new NotFoundException('Organizer team member not found.');
    }

    if (membership.role === 'OWNER' || membership.userId === ownerUserId) {
      throw new ForbiddenException(
        'An organizer owner cannot be deactivated through team management.',
      );
    }

    if (membership.status === 'SUSPENDED') {
      throw new ConflictException('This team member is already deactivated.');
    }

    return this.prisma.organizerMember.update({
      where: { id: memberId },
      data: { status: 'SUSPENDED' },
      select: {
        id: true,
        role: true,
        status: true,
        createdAt: true,
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            phone: true,
            status: true,
          },
        },
      },
    });
  }
}
