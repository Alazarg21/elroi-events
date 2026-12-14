import { IsIn, IsString, MinLength } from 'class-validator';

export type EventStaffRoleInput =
  | 'EVENT_MANAGER'
  | 'CHECK_IN_STAFF';

export class CreateEventStaffDto {
  @IsString()
  @MinLength(1)
  userId!: string;

  @IsIn(['EVENT_MANAGER', 'CHECK_IN_STAFF'])
  role!: EventStaffRoleInput;
}
