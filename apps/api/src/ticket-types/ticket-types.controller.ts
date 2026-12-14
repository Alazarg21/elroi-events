
import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { CreateTicketTypeDto } from './dto/create-ticket-type.dto.js';
import { UpdateTicketTypeDto } from './dto/update-ticket-type.dto.js';
import { TicketTypesService } from './ticket-types.service.js';

interface AuthenticatedRequest {
  user: {
    id: string;
    roles: string[];
  };
}

@Controller('api/events/:eventId/ticket-types')
export class TicketTypesController {
  constructor(
    private readonly ticketTypesService: TicketTypesService,
  ) {}

  @Get('manage')
  @UseGuards(JwtAuthGuard)
  findManage(
    @Param('eventId') eventId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.ticketTypesService.findManage(
      eventId,
      request.user.id,
    );
  }

  @Get()
  findPublic(@Param('eventId') eventId: string) {
    return this.ticketTypesService.findPublic(eventId);
  }

  @Post()
  @UseGuards(JwtAuthGuard)
  create(
    @Param('eventId') eventId: string,
    @Req() request: AuthenticatedRequest,
    @Body() dto: CreateTicketTypeDto,
  ) {
    return this.ticketTypesService.create(
      eventId,
      request.user.id,
      dto,
    );
  }
}

@Controller('api/ticket-types')
export class TicketTypeManagementController {
  constructor(
    private readonly ticketTypesService: TicketTypesService,
  ) {}

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  update(
    @Param('id') id: string,
    @Req() request: AuthenticatedRequest,
    @Body() dto: UpdateTicketTypeDto,
  ) {
    return this.ticketTypesService.update(
      id,
      request.user.id,
      dto,
    );
  }

  @Patch(':id/deactivate')
  @UseGuards(JwtAuthGuard)
  deactivate(
    @Param('id') id: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.ticketTypesService.deactivate(
      id,
      request.user.id,
    );
  }
}
