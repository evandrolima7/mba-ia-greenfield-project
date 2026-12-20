import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayNotEmpty,
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { Transform } from 'class-transformer';
import {
  MAX_VIDEO_PARTS,
  MAX_VIDEO_SIZE,
  VIDEO_CONTENT_TYPES,
} from '../video.constants';
import type { VideoContentType } from '../video.constants';

export class CreateVideoDto {
  @ApiProperty({ maxLength: 200 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  title: string;

  @ApiProperty({ enum: [...VIDEO_CONTENT_TYPES] })
  @IsIn(VIDEO_CONTENT_TYPES)
  contentType: VideoContentType;

  @ApiProperty({ minimum: 1, maximum: MAX_VIDEO_SIZE })
  @IsInt()
  @Min(1)
  @Max(MAX_VIDEO_SIZE)
  sizeBytes: number;
}

export class SignVideoPartsDto {
  @ApiProperty({
    type: 'array',
    items: { type: 'integer', minimum: 1, maximum: MAX_VIDEO_PARTS },
    maxItems: MAX_VIDEO_PARTS,
  })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(MAX_VIDEO_PARTS)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(MAX_VIDEO_PARTS, { each: true })
  partNumbers: number[];
}

export class SignedVideoPartDto {
  @ApiProperty()
  partNumber: number;

  @ApiProperty()
  sizeBytes: number;

  @ApiProperty({ format: 'uri' })
  url: string;
}

export class SignedVideoPartsDto {
  @ApiProperty({ type: [SignedVideoPartDto] })
  parts: SignedVideoPartDto[];
}
