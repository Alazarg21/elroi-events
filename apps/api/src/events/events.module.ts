import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module.js';
import { EventsController } from './events.controller.js';
import { EventAuditController } from './event-audit.controller.js';
import { EventStaffController } from './event-staff.controller.js';
import { PlatformEventsController } from './platform-events.controller.js';
import { EventAuditService } from './event-audit.service.js';
import { EventStaffService } from './event-staff.service.js';
import { EventsService } from './events.service.js';

@Module({
  imports: [AuthModule],
  controllers: [
    EventsController,
    PlatformEventsController,
    EventStaffController,
    EventAuditController,
  ],
  providers: [
    EventsService,
    EventStaffService,
    EventAuditService,
  ],
  exports: [
    EventsService,
    EventStaffService,
    EventAuditService,
  ],
})
export class EventsModule {}
