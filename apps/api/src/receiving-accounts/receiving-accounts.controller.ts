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
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/roles.decorator.js';

import { CreateReceivingAccountDto } from './dto/create-receiving-account.dto.js';
import { UpdateReceivingAccountDto } from './dto/update-receiving-account.dto.js';
import { ReceivingAccountsService } from './receiving-accounts.service.js';

interface AuthenticatedRequest {
  user: {
    id: string;
    roles: string[];
  };
}

@Controller('api/events/:eventId/receiving-accounts')
export class EventReceivingAccountsController {
  constructor(
    private readonly receivingAccountsService: ReceivingAccountsService,
  ) {}

  @Get()
  findPublic(@Param('eventId') eventId: string) {
    return this.receivingAccountsService.findPublicForEvent(eventId);
  }
}

@Controller('api/organizers/:organizerId/receiving-accounts')
@UseGuards(JwtAuthGuard)
export class OrganizerReceivingAccountsController {
  constructor(
    private readonly receivingAccountsService: ReceivingAccountsService,
  ) {}

  @Get()
  findMine(
    @Param('organizerId') organizerId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.receivingAccountsService.findOrganizerAccounts(
      organizerId,
      request.user.id,
    );
  }

  @Post()
  create(
    @Param('organizerId') organizerId: string,
    @Req() request: AuthenticatedRequest,
    @Body() dto: CreateReceivingAccountDto,
  ) {
    return this.receivingAccountsService.createOrganizerAccount(
      organizerId,
      request.user.id,
      dto,
    );
  }

  @Patch(':accountId')
  update(
    @Param('organizerId') organizerId: string,
    @Param('accountId') accountId: string,
    @Req() request: AuthenticatedRequest,
    @Body() dto: UpdateReceivingAccountDto,
  ) {
    return this.receivingAccountsService.updateOrganizerAccount(
      organizerId,
      accountId,
      request.user.id,
      dto,
    );
  }
}

@Controller('api/platform/receiving-accounts')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN', 'SUPER_ADMIN')
export class PlatformReceivingAccountsController {
  constructor(
    private readonly receivingAccountsService: ReceivingAccountsService,
  ) {}

  @Get()
  findAll() {
    return this.receivingAccountsService.findPlatformAccounts();
  }

  @Post()
  create(@Body() dto: CreateReceivingAccountDto) {
    return this.receivingAccountsService.createPlatformAccount(dto);
  }

  @Patch(':accountId')
  update(
    @Param('accountId') accountId: string,
    @Body() dto: UpdateReceivingAccountDto,
  ) {
    return this.receivingAccountsService.updatePlatformAccount(
      accountId,
      dto,
    );
  }
}
