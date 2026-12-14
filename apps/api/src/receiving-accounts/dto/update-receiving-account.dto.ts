import {
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class UpdateReceivingAccountDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  provider?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  accountHolderName?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  accountNumber?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  instructions?: string;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
