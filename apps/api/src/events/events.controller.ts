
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

import { CreateEventDto } from './dto/create-event.dto.js';
import { UpdateEventDto } from './dto/update-event.dto.js';
import { RejectEventDto } from './dto/reject-event.dto.js';
import { PublicEventQueryDto } from './dto/public-event-query.dto.js';
import { EventsService } from './events.service.js';

interface AuthenticatedRequest {
  user: {
    id: string;
    roles: string[];
  };
}

@Controller('api/events')
export class EventsController {
  constructor(private readonly eventsService: EventsService) {}

  // Public: browse published events.
  @Get()
  findPublic(@Query() query: PublicEventQueryDto) {
    return this.eventsService.findPublic(query);
  }

  // Organizer: list events belonging to their organizations.
  @Get('mine')
  @UseGuards(JwtAuthGuard)
  findMine(@Req() request: AuthenticatedRequest) {
    return this.eventsService.findMine(request.user.id);
  }

  // Platform moderators: view pending events.
  @Get('admin/pending')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('SUPER_ADMIN', 'ADMIN', 'EVENT_MODERATOR')
  findPending() {
    return this.eventsService.findPending();
  }

  // Public: only published events are visible without authentication.
  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.eventsService.findPublicDetails(id);
  }

  // Organizer: create a draft.
  @Post()
  @UseGuards(JwtAuthGuard)
  create(
    @Req() request: AuthenticatedRequest,
    @Body() dto: CreateEventDto,
  ) {
    return this.eventsService.create(request.user.id, dto);
  }

  // Organizer: edit their own draft or rejected event.
  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  update(
    @Param('id') id: string,
    @Req() request: AuthenticatedRequest,
    @Body() dto: UpdateEventDto,
  ) {
    return this.eventsService.update(id, request.user.id, dto);
  }

  // Organizer: submit for approval.
  @Post(':id/submit')
  @UseGuards(JwtAuthGuard)
  submit(
    @Param('id') id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.eventsService.submit(id, request.user.id);
  }

  // Platform moderators: approve.
  @Patch(':id/approve')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('SUPER_ADMIN', 'ADMIN', 'EVENT_MODERATOR')
  approve(
    @Param('id') id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.eventsService.approve(id, request.user.id);
  }

  // Platform moderators: reject.
  @Patch(':id/reject')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('SUPER_ADMIN', 'ADMIN', 'EVENT_MODERATOR')
  reject(
    @Param('id') id: string,
    @Req() request: AuthenticatedRequest,
    @Body() dto: RejectEventDto,
  ) {
    return this.eventsService.reject(
      id,
      request.user.id,
      dto.reason,
    );
  }

  // Organizer: publish an approved event.
  @Patch(':id/publish')
  @UseGuards(JwtAuthGuard)
  publish(
    @Param('id') id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.eventsService.publish(id, request.user.id);
  }
}
