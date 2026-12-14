import {
  Body,
  Controller,
  Get,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { CheckInsService } from './check-ins.service.js';

interface AuthenticatedRequest {
  user: {
    id: string;
    roles: string[];
  };
}

interface ScanTicketDto {
  eventId: string;
  qrToken: string;
}

@Controller('api/check-ins')
@UseGuards(JwtAuthGuard)
export class CheckInsController {
  constructor(private readonly checkInsService: CheckInsService) {}

  @Get('events')
  findAuthorizedEvents(@Req() request: AuthenticatedRequest) {
    return this.checkInsService.findAuthorizedEvents(request.user.id);
  }

  @Post('scan')
  scan(
    @Body() body: ScanTicketDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.checkInsService.scan(
      request.user.id,
      body.eventId,
      body.qrToken,
    );
  }
}
