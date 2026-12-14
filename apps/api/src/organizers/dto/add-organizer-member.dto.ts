import {
  IsEmail,
  IsIn,
  IsString,
  MaxLength,
} from 'class-validator';

export class AddOrganizerMemberDto {
  @IsEmail()
  @MaxLength(254)
  email!: string;

  @IsString()
  @IsIn(['MANAGER', 'PAYMENT_VERIFIER'])
  role!: 'MANAGER' | 'PAYMENT_VERIFIER';
}
