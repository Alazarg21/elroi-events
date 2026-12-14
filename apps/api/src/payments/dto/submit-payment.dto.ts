import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class SubmitPaymentDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(191)
  receivingAccountId!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  transactionReference!: string;
}
