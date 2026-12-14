import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsInt,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class CreateOrderItemDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  ticketTypeId!: string;

  @IsInt()
  @Min(1)
  @Max(1000000)
  quantity!: number;
}

export class CreateOrderDto {
  @IsString()
  @MinLength(1)
  @MaxLength(100)
  eventId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateOrderItemDto)
  items!: CreateOrderItemDto[];
}
