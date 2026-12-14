import {
  IsIn,
  IsString,
} from 'class-validator';

export class UpdateOrganizerMemberDto {
  @IsString()
  @IsIn(['MANAGER', 'PAYMENT_VERIFIER'])
  role!: 'MANAGER' | 'PAYMENT_VERIFIER';
}
