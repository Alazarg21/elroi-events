import {
  Controller,
  Get,
  Param,
  Req,
  UseGuards,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/roles.decorator.js';
import { TicketsService } from './tickets.service.js';

interface AuthenticatedRequest {
  user: {
    id: string;
    roles: string[];
  };
}

@Controller('api/tickets')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('CUSTOMER')
export class TicketsController {
  constructor(private readonly ticketsService: TicketsService) {}

  @Get('mine')
  findMine(@Req() request: AuthenticatedRequest) {
    return this.ticketsService.findMine(request.user.id);
  }

  @Get(':ticketId')
  findOne(
    @Param('ticketId') ticketId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.ticketsService.findOne(ticketId, request.user.id);
  }
}
