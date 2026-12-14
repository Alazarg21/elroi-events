
import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/roles.decorator.js';

import { CreateVenueDto } from './dto/create-venue.dto.js';
import { CreatePlatformVenueDto } from './dto/create-platform-venue.dto.js';
import { UpdateVenueDto } from './dto/update-venue.dto.js';
import { VenuesService } from './venues.service.js';

interface AuthenticatedRequest {
  user: {
    id: string;
    roles: string[];
  };
}

@Controller('api/venues')
export class VenuesController {
  constructor(private readonly venuesService: VenuesService) {}

  @Get()
  findAll() {
    return this.venuesService.findAll();
  }

  @Get('mine')
  @UseGuards(JwtAuthGuard)
  findMine(
    @Query('organizerId') organizerId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.venuesService.findMine(
      organizerId,
      request.user.id,
    );
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.venuesService.findOne(id);
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  create(
    @Req() request: AuthenticatedRequest,
    @Body() dto: CreateVenueDto,
  ) {
    return this.venuesService.create(request.user.id, dto);
  }

  @Post('platform')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('ADMIN', 'SUPER_ADMIN')
  createPlatformVenue(@Body() dto: CreatePlatformVenueDto) {
    return this.venuesService.createPlatformVenue(dto);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  update(
    @Param('id') id: string,
    @Req() request: AuthenticatedRequest,
    @Body() dto: UpdateVenueDto,
  ) {
    return this.venuesService.update(
      id,
      request.user.id,
      request.user.roles,
      dto,
    );
  }
}
