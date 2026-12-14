import {
  Controller,
  Get,
  Param,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { EventAuditService } from './event-audit.service.js';

interface AuthenticatedRequest {
  user: {
    id: string;
    roles: string[];
  };
}

@Controller('api/events/:eventId/audit-logs')
@UseGuards(JwtAuthGuard)
export class EventAuditController {
  constructor(
    private readonly eventAuditService: EventAuditService,
  ) {}

  @Get()
  findAll(
    @Param('eventId') eventId: string,
    @Query('limit') limit: string | undefined,
    @Query('cursor') cursor: string | undefined,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.eventAuditService.findAll(
      eventId,
      request.user.id,
      limit,
      cursor,
    );
  }
}
