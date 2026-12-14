import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';

import { RejectPaymentDto } from './dto/reject-payment.dto.js';
import { PaymentsService } from './payments.service.js';

interface AuthenticatedRequest {
  user: {
    id: string;
    roles: string[];
  };
}

@Controller('api/payments')
@UseGuards(JwtAuthGuard)
export class PaymentReviewsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Get('reports')
  getReports(@Req() request: AuthenticatedRequest) {
    return this.paymentsService.getPaymentReports(request.user.id);
  }

  @Get('review/pending')
  findPending(
    @Req() request: AuthenticatedRequest,
  ) {
    return this.paymentsService.findPendingOrganizerPayments(
      request.user.id,
    );
  }

  @Post(':paymentId/proof')
  getProof(
    @Param('paymentId') paymentId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.paymentsService.getPaymentProof(
      paymentId,
      request.user.id,
    );
  }

  @Post(':paymentId/approve')
  approve(
    @Param('paymentId') paymentId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.paymentsService.approvePayment(
      paymentId,
      request.user.id,
    );
  }

  @Post(':paymentId/reject')
  reject(
    @Param('paymentId') paymentId: string,
    @Req() request: AuthenticatedRequest,
    @Body() dto: RejectPaymentDto,
  ) {
    return this.paymentsService.rejectPayment(
      paymentId,
      request.user.id,
      dto.reason,
    );
  }
}
