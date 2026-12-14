import {
  BadRequestException,
  Body,
  Controller,
  Param,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';

import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { Roles } from '../auth/roles.decorator.js';

import { SubmitPaymentDto } from './dto/submit-payment.dto.js';
import {
  PaymentProofUpload,
  PaymentsService,
} from './payments.service.js';

interface AuthenticatedRequest {
  user: {
    id: string;
    roles: string[];
  };
}

@Controller('api/payments')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('CUSTOMER')
export class PaymentsController {
  constructor(private readonly paymentsService: PaymentsService) {}

  @Post('orders/:orderId/submit')
  @UseInterceptors(
    FileInterceptor('proof', {
      limits: {
        fileSize: 5 * 1024 * 1024,
        files: 1,
      },
    }),
  )
  submit(
    @Param('orderId') orderId: string,
    @Req() request: AuthenticatedRequest,
    @UploadedFile() file: PaymentProofUpload | undefined,
    @Body() dto: SubmitPaymentDto,
  ) {
    if (!file) {
      throw new BadRequestException(
        'Upload the payment proof image using the proof field.',
      );
    }

    return this.paymentsService.submitPayment(
      orderId,
      request.user.id,
      dto,
      file,
    );
  }
}
