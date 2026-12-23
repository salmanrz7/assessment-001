import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsNumber, Max, Min } from 'class-validator';

export class CreateRequestDto {
  @ApiProperty({ example: 40.7128, description: 'Pickup latitude' })
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  pickupLat: number;

  @ApiProperty({ example: -74.006, description: 'Pickup longitude' })
  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  pickupLng: number;

  @ApiProperty({ example: 40.758, description: 'Destination latitude' })
  @Type(() => Number)
  @IsNumber()
  @Min(-90)
  @Max(90)
  destinationLat: number;

  @ApiProperty({ example: -73.9855, description: 'Destination longitude' })
  @Type(() => Number)
  @IsNumber()
  @Min(-180)
  @Max(180)
  destinationLng: number;
}
