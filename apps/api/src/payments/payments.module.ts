import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module.js';
import { StorageModule } from '../storage/storage.module.js';

import { PaymentReviewsController } from './payment-reviews.controller.js';
import { PaymentsController } from './payments.controller.js';
import { PaymentsService } from './payments.service.js';

@Module({
  imports: [AuthModule, StorageModule],
  controllers: [PaymentsController, PaymentReviewsController],
  providers: [PaymentsService],
  exports: [PaymentsService],
})
export class PaymentsModule {}
