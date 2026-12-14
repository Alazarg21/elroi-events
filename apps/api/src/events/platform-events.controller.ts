import {
  Body,
  Controller,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/roles.decorator.js';

import { CreatePlatformEventDto } from './dto/create-platform-event.dto.js';
import { EventsService } from './events.service.js';

interface AuthenticatedRequest {
  user: {
    id: string;
    roles: string[];
  };
}

@Controller('api/admin/events')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'SUPER_ADMIN')
export class PlatformEventsController {
  constructor(private readonly eventsService: EventsService) {}

  @Post()
  create(
    @Req() request: AuthenticatedRequest,
    @Body() dto: CreatePlatformEventDto,
  ) {
    return this.eventsService.createPlatformEvent(
      request.user.id,
      dto,
    );
  }

  @Post(':id/submit')
  submit(
    @Param('id') id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.eventsService.submitPlatformEvent(id, request.user.id);
  }

  @Patch(':id/publish')
  publish(@Param('id') id: string) {
    return this.eventsService.publishPlatformEvent(id);
  }
}
