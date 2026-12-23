import { ApiProperty } from '@nestjs/swagger';
import { IsEnum } from 'class-validator';
import { AvailabilityStatus } from '../../common/enums';

export class UpdateAvailabilityDto {
  @ApiProperty({ enum: AvailabilityStatus, example: AvailabilityStatus.AVAILABLE })
  @IsEnum(AvailabilityStatus)
  availability: AvailabilityStatus;
}
