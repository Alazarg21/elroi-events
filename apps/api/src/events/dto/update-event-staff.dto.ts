import { IsBoolean, IsIn, IsOptional } from 'class-validator';

import type { EventStaffRoleInput } from './create-event-staff.dto.js';

export class UpdateEventStaffDto {
  @IsOptional()
  @IsIn(['EVENT_MANAGER', 'CHECK_IN_STAFF'])
  role?: EventStaffRoleInput;

  @IsOptional()
  @IsBoolean()
  active?: boolean;
}
