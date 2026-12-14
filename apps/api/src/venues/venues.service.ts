
import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateVenueDto } from './dto/create-venue.dto.js';
import { CreatePlatformVenueDto } from './dto/create-platform-venue.dto.js';
import { UpdateVenueDto } from './dto/update-venue.dto.js';

@Injectable()
export class VenuesService {
  constructor(private readonly prisma: PrismaService) {}

  private isPlatformAdmin(roles: string[]): boolean {
    return roles.some((role) =>
      ['ADMIN', 'SUPER_ADMIN'].includes(role),
    );
  }

  private async authorizeOrganizer(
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
      select: { id: true },
    });

    if (!organizer) {
      throw new ForbiddenException(
        'You must be an active owner or manager of a verified organizer to manage its venues.',
      );
    }

    return organizer;
  }

  async findAll() {
    return this.prisma.venue.findMany({
      where: {
        OR: [
          { organizerId: null },
          {
            events: {
              some: {
                status: 'PUBLISHED',
              },
            },
          },
        ],
      },
      include: {
        _count: {
          select: {
            events: {
              where: { status: 'PUBLISHED' },
            },
          },
        },
      },
      orderBy: [
        { city: 'asc' },
        { name: 'asc' },
      ],
    });
  }

  async findOne(venueId: string) {
    const venue = await this.prisma.venue.findFirst({
      where: {
        id: venueId,
        OR: [
          { organizerId: null },
          {
            events: {
              some: {
                status: 'PUBLISHED',
              },
            },
          },
        ],
      },
      include: {
        _count: {
          select: {
            events: {
              where: { status: 'PUBLISHED' },
            },
          },
        },
      },
    });

    if (!venue) {
      throw new NotFoundException('Venue not found.');
    }

    return venue;
  }

  async findMine(organizerId: string, userId: string) {
    await this.authorizeOrganizer(organizerId, userId);

    return this.prisma.venue.findMany({
      where: { organizerId },
      include: {
        _count: {
          select: { events: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async create(userId: string, dto: CreateVenueDto) {
    await this.authorizeOrganizer(dto.organizerId, userId);

    return this.prisma.venue.create({
      data: {
        organizerId: dto.organizerId,
        name: dto.name.trim(),
        address: dto.address.trim(),
        city: dto.city.trim(),
        region: dto.region?.trim() || null,
        country: dto.country?.trim() || 'Ethiopia',
        latitude: dto.latitude,
        longitude: dto.longitude,
        description: dto.description?.trim() || null,
      },
    });
  }

  async createPlatformVenue(dto: CreatePlatformVenueDto) {
    return this.prisma.venue.create({
      data: {
        organizerId: null,
        name: dto.name.trim(),
        address: dto.address.trim(),
        city: dto.city.trim(),
        region: dto.region?.trim() || null,
        country: dto.country?.trim() || 'Ethiopia',
        latitude: dto.latitude,
        longitude: dto.longitude,
        description: dto.description?.trim() || null,
      },
    });
  }

  async update(
    venueId: string,
    userId: string,
    roles: string[],
    dto: UpdateVenueDto,
  ) {
    const venue = await this.prisma.venue.findUnique({
      where: { id: venueId },
      select: {
        id: true,
        organizerId: true,
      },
    });

    if (!venue) {
      throw new NotFoundException('Venue not found.');
    }

    if (this.isPlatformAdmin(roles)) {
      // Platform administrators can manage all venues.
    } else {
      if (!venue.organizerId) {
        throw new ForbiddenException(
          'Only platform administrators can manage shared venues.',
        );
      }

      await this.authorizeOrganizer(venue.organizerId, userId);
    }

    return this.prisma.venue.update({
      where: { id: venueId },
      data: {
        ...(dto.name !== undefined && {
          name: dto.name.trim(),
        }),
        ...(dto.address !== undefined && {
          address: dto.address.trim(),
        }),
        ...(dto.city !== undefined && {
          city: dto.city.trim(),
        }),
        ...(dto.region !== undefined && {
          region: dto.region.trim() || null,
        }),
        ...(dto.country !== undefined && {
          country: dto.country.trim(),
        }),
        ...(dto.latitude !== undefined && {
          latitude: dto.latitude,
        }),
        ...(dto.longitude !== undefined && {
          longitude: dto.longitude,
        }),
        ...(dto.description !== undefined && {
          description: dto.description.trim() || null,
        }),
      },
    });
  }
}
