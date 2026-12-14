import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module.js';

import {
  EventReceivingAccountsController,
  OrganizerReceivingAccountsController,
  PlatformReceivingAccountsController,
} from './receiving-accounts.controller.js';

import { ReceivingAccountsService } from './receiving-accounts.service.js';

@Module({
  imports: [AuthModule],
  controllers: [
    EventReceivingAccountsController,
    OrganizerReceivingAccountsController,
    PlatformReceivingAccountsController,
  ],
  providers: [ReceivingAccountsService],
  exports: [ReceivingAccountsService],
})
export class ReceivingAccountsModule {}
