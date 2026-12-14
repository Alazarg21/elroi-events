import {
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateReceivingAccountDto {
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  provider!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(120)
  accountHolderName!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(100)
  accountNumber!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  instructions?: string;
}