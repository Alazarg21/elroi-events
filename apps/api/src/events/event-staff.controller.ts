import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { CreateEventStaffDto } from './dto/create-event-staff.dto.js';
import { UpdateEventStaffDto } from './dto/update-event-staff.dto.js';
import { EventStaffService } from './event-staff.service.js';

interface AuthenticatedRequest {
  user: {
    id: string;
    roles: string[];
  };
}

@Controller('api/events/:eventId/staff')
@UseGuards(JwtAuthGuard)
export class EventStaffController {
  constructor(
    private readonly eventStaffService: EventStaffService,
  ) {}

  @Post()
  create(
    @Param('eventId') eventId: string,
    @Req() request: AuthenticatedRequest,
    @Body() dto: CreateEventStaffDto,
  ) {
    return this.eventStaffService.create(
      eventId,
      request.user.id,
      dto,
    );
  }

  @Get()
  findAll(
    @Param('eventId') eventId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.eventStaffService.findAll(
      eventId,
      request.user.id,
    );
  }

  @Patch(':staffId')
  update(
    @Param('eventId') eventId: string,
    @Param('staffId') staffId: string,
    @Req() request: AuthenticatedRequest,
    @Body() dto: UpdateEventStaffDto,
  ) {
    return this.eventStaffService.update(
      eventId,
      staffId,
      request.user.id,
      dto,
    );
  }

  @Delete(':staffId')
  remove(
    @Param('eventId') eventId: string,
    @Param('staffId') staffId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.eventStaffService.remove(
      eventId,
      staffId,
      request.user.id,
    );
  }
}
