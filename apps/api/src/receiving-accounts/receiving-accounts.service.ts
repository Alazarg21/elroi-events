import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { PrismaService } from '../prisma/prisma.service.js';
import { CreateReceivingAccountDto } from './dto/create-receiving-account.dto.js';
import { UpdateReceivingAccountDto } from './dto/update-receiving-account.dto.js';

@Injectable()
export class ReceivingAccountsService {
  constructor(private readonly prisma: PrismaService) {}

  private async authorizeOrganizerOwner(organizerId: string, userId: string) {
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
        'Only the active organizer owner can manage receiving accounts.',
      );
    }
  }

  async findPublicForEvent(eventId: string) {
    const event = await this.prisma.event.findFirst({
      where: {
        id: eventId,
        status: 'PUBLISHED',
      },
      select: {
        id: true,
        organizerId: true,
      },
    });

    if (!event) {
      throw new NotFoundException('Published event not found.');
    }

    return this.prisma.receivingAccount.findMany({
      where: event.organizerId
        ? {
            ownerType: 'ORGANIZER',
            organizerId: event.organizerId,
            isActive: true,
          }
        : {
            ownerType: 'PLATFORM',
            organizerId: null,
            isActive: true,
          },
      select: {
        id: true,
        provider: true,
        accountHolderName: true,
        accountNumber: true,
        instructions: true,
      },
      orderBy: {
        createdAt: 'asc',
      },
    });
  }

  async findOrganizerAccounts(organizerId: string, userId: string) {
    await this.authorizeOrganizerOwner(organizerId, userId);

    return this.prisma.receivingAccount.findMany({
      where: {
        ownerType: 'ORGANIZER',
        organizerId,
      },
      orderBy: {
        createdAt: 'asc',
      },
    });
  }

  async createOrganizerAccount(
    organizerId: string,
    userId: string,
    dto: CreateReceivingAccountDto,
  ) {
    await this.authorizeOrganizerOwner(organizerId, userId);

    return this.prisma.receivingAccount.create({
      data: {
        ownerType: 'ORGANIZER',
        organizerId,
        provider: dto.provider.trim(),
        accountHolderName: dto.accountHolderName.trim(),
        accountNumber: dto.accountNumber.trim(),
        instructions: dto.instructions?.trim() || null,
      },
    });
  }

  async updateOrganizerAccount(
    organizerId: string,
    accountId: string,
    userId: string,
    dto: UpdateReceivingAccountDto,
  ) {
    await this.authorizeOrganizerOwner(organizerId, userId);

    const account = await this.prisma.receivingAccount.findFirst({
      where: {
        id: accountId,
        ownerType: 'ORGANIZER',
        organizerId,
      },
      include: {
        _count: {
          select: { payments: true },
        },
      },
    });

    if (!account) {
      throw new NotFoundException('Receiving account not found.');
    }

    const changingDetails =
      dto.provider !== undefined ||
      dto.accountHolderName !== undefined ||
      dto.accountNumber !== undefined ||
      dto.instructions !== undefined;

    if (account._count.payments > 0 && changingDetails) {
      throw new ConflictException(
        'Account details cannot be changed after payments have been linked. You can deactivate this account and create a new one.',
      );
    }

    return this.prisma.receivingAccount.update({
      where: { id: accountId },
      data: {
        ...(dto.provider !== undefined && {
          provider: dto.provider.trim(),
        }),
        ...(dto.accountHolderName !== undefined && {
          accountHolderName: dto.accountHolderName.trim(),
        }),
        ...(dto.accountNumber !== undefined && {
          accountNumber: dto.accountNumber.trim(),
        }),
        ...(dto.instructions !== undefined && {
          instructions: dto.instructions.trim() || null,
        }),
        ...(dto.isActive !== undefined && {
          isActive: dto.isActive,
        }),
      },
    });
  }

  async findPlatformAccounts() {
    return this.prisma.receivingAccount.findMany({
      where: {
        ownerType: 'PLATFORM',
        organizerId: null,
      },
      orderBy: {
        createdAt: 'asc',
      },
    });
  }

  async createPlatformAccount(dto: CreateReceivingAccountDto) {
    return this.prisma.receivingAccount.create({
      data: {
        ownerType: 'PLATFORM',
        organizerId: null,
        provider: dto.provider.trim(),
        accountHolderName: dto.accountHolderName.trim(),
        accountNumber: dto.accountNumber.trim(),
        instructions: dto.instructions?.trim() || null,
      },
    });
  }

  async updatePlatformAccount(
    accountId: string,
    dto: UpdateReceivingAccountDto,
  ) {
    const account = await this.prisma.receivingAccount.findFirst({
      where: {
        id: accountId,
        ownerType: 'PLATFORM',
        organizerId: null,
      },
      include: {
        _count: {
          select: { payments: true },
        },
      },
    });

    if (!account) {
      throw new NotFoundException('Receiving account not found.');
    }

    const changingDetails =
      dto.provider !== undefined ||
      dto.accountHolderName !== undefined ||
      dto.accountNumber !== undefined ||
      dto.instructions !== undefined;

    if (account._count.payments > 0 && changingDetails) {
      throw new ConflictException(
        'Account details cannot be changed after payments have been linked. You can deactivate this account and create a new one.',
      );
    }

    return this.prisma.receivingAccount.update({
      where: { id: accountId },
      data: {
        ...(dto.provider !== undefined && {
          provider: dto.provider.trim(),
        }),
        ...(dto.accountHolderName !== undefined && {
          accountHolderName: dto.accountHolderName.trim(),
        }),
        ...(dto.accountNumber !== undefined && {
          accountNumber: dto.accountNumber.trim(),
        }),
        ...(dto.instructions !== undefined && {
          instructions: dto.instructions.trim() || null,
        }),
        ...(dto.isActive !== undefined && {
          isActive: dto.isActive,
        }),
      },
    });
  }
}
