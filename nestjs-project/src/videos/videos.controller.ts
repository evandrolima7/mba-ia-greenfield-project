import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Redirect,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiConflictResponse,
  ApiHeader,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiResponse,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { JwtPayload } from '../auth/auth.types';
import { ApiErrorEnvelope } from '../common/openapi/api-error-envelope.dto';
import { VideoResponseDto, toVideoResponse } from './dto/video-response.dto';
import {
  CreateVideoDto,
  SignedVideoPartsDto,
  SignVideoPartsDto,
} from './dto/video-upload.dto';
import { VideosService } from './videos.service';

@ApiTags('Videos')
@ApiBearerAuth('access-token')
@ApiUnauthorizedResponse({ type: ApiErrorEnvelope })
@ApiNotFoundResponse({ type: ApiErrorEnvelope })
@Controller('videos')
export class VideosController {
  constructor(private readonly videos: VideosService) {}

  @Post()
  @Header('Cache-Control', 'no-store')
  @ApiCreatedResponse({ type: VideoResponseDto })
  async create(
    @CurrentUser() user: JwtPayload,
    @Body() body: CreateVideoDto,
  ): Promise<VideoResponseDto> {
    return toVideoResponse(await this.videos.create(user.sub, body));
  }

  @Post(':id/upload/parts')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: SignedVideoPartsDto })
  signParts(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SignVideoPartsDto,
  ): Promise<SignedVideoPartsDto> {
    return this.videos.signParts(user.sub, id, body.partNumbers);
  }

  @Post(':id/upload/complete')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: VideoResponseDto })
  async complete(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<VideoResponseDto> {
    return toVideoResponse(await this.videos.complete(user.sub, id));
  }

  @Get(':id')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: VideoResponseDto })
  async get(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<VideoResponseDto> {
    return toVideoResponse(await this.videos.get(user.sub, id));
  }

  @Get(':id/stream')
  @Redirect('', 307)
  @Header('Cache-Control', 'no-store')
  @ApiHeader({
    name: 'Range',
    required: false,
    description: 'Encaminhe o Range ao object storage.',
  })
  @ApiResponse({
    status: 307,
    description: 'URL de reprodução no object storage',
  })
  @ApiConflictResponse({ type: ApiErrorEnvelope })
  async stream(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return { url: await this.videos.mediaUrl(user.sub, id, 'stream') };
  }

  @Get(':id/download')
  @Redirect('', 307)
  @Header('Cache-Control', 'no-store')
  @ApiResponse({
    status: 307,
    description: 'URL de download no object storage',
  })
  @ApiConflictResponse({ type: ApiErrorEnvelope })
  async download(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return { url: await this.videos.mediaUrl(user.sub, id, 'download') };
  }

  @Get(':id/thumbnail')
  @Redirect('', 307)
  @Header('Cache-Control', 'no-store')
  @ApiResponse({ status: 307, description: 'URL do JPEG no object storage' })
  @ApiConflictResponse({ type: ApiErrorEnvelope })
  async thumbnail(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return { url: await this.videos.mediaUrl(user.sub, id, 'thumbnail') };
  }
}
