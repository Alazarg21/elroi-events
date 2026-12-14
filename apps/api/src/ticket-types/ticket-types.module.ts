
import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module.js';
import {
  TicketTypeManagementController,
  TicketTypesController,
} from './ticket-types.controller.js';
import { TicketTypesService } from './ticket-types.service.js';

@Module({
  imports: [AuthModule],
  controllers: [
    TicketTypesController,
    TicketTypeManagementController,
  ],
  providers: [TicketTypesService],
  exports: [TicketTypesService],
})
export class TicketTypesModule {}
