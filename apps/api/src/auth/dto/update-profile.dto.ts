import { Transform } from 'class-transformer';
import {
  IsIn,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class UpdateProfileDto {
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  firstName?: string;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(80)
  lastName?: string | null;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.replace(/[()\s-]/g, '') : value,
  )
  @IsString()
  @Matches(/^(?:\+?[1-9]\d{6,14}|0[79]\d{8})$/, {
    message: 'Enter a valid phone number.',
  })
  phone?: string | null;

  @IsOptional()
  @IsIn(['EN', 'AM', 'TI'])
  language?: 'EN' | 'AM' | 'TI';
}
