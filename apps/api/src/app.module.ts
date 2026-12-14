import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { createObserveModule } from '@nestjs/observe';

import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { AuthModule } from './auth/auth.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { OrganizersModule } from './organizers/organizers.module.js';
import { EventsModule } from './events/events.module.js';
import { CategoriesModule } from './categories/categories.module.js';
import { VenuesModule } from './venues/venues.module.js';
import { TicketTypesModule } from './ticket-types/ticket-types.module.js';
import { OrdersModule } from './orders/orders.module.js';
import { StorageModule } from './storage/storage.module.js';
import { ReceivingAccountsModule } from './receiving-accounts/receiving-accounts.module.js';
import { PaymentsModule } from './payments/payments.module.js';
import { TicketsModule } from './tickets/tickets.module.js';
import { CheckInsModule } from './check-ins/check-ins.module.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

@Module({
  imports: [
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
      serviceId: 'api',
    }),
    ScheduleModule.forRoot(),
    PrismaModule,
    AuthModule,
    OrganizersModule,
    EventsModule,
    CategoriesModule,
    VenuesModule,
    TicketTypesModule,
    OrdersModule,
    StorageModule,
    ReceivingAccountsModule,
    PaymentsModule,
    TicketsModule,
    CheckInsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
