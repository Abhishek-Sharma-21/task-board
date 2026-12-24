import {
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Request, Response } from 'express';

import { JwtGuard } from '../auth/guards/jwt.guard.js';
import {
  ProjectFilesService,
  type UploadedMultipartFile,
} from './project-files.service.js';

interface AuthenticatedRequest extends Request {
  user: {
    sub: string;
  };
}

const SAFE_INLINE_MIME_TYPES = new Set([
  'image/gif',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export function getDownloadResponseHeaders(
  mimeType: string,
  originalName: string,
  requestInline: boolean,
) {
  const normalizedMimeType = mimeType.trim().toLowerCase();
  const validMimeType = /^[a-z0-9!#$&^_.+-]+\/[a-z0-9!#$&^_.+-]+$/.test(
    normalizedMimeType,
  );
  const safeMimeType = validMimeType
    ? normalizedMimeType
    : 'application/octet-stream';
  const dispositionType =
    requestInline && SAFE_INLINE_MIME_TYPES.has(safeMimeType)
      ? 'inline'
      : 'attachment';
  const safeName = originalName.replace(/["\\\r\n]/g, '_');

  return {
    contentType: safeMimeType,
    contentDisposition: `${dispositionType}; filename="${safeName}"`,
  };
}

@Controller('projects/:projectId/files')
@UseGuards(JwtGuard)
export class ProjectFilesController {
  constructor(private readonly projectFilesService: ProjectFilesService) {}

  @Get()
  listFiles(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Req() request: AuthenticatedRequest,
    @Query('page') page?: string,
    @Query('limit') limit?: string,
    @Query('search') search?: string,
  ) {
    return this.projectFilesService.listFiles(
      projectId,
      request.user.sub,
      page ? Number(page) : 1,
      limit ? Number(limit) : 50,
      search,
    );
  }

  @Post()
  @Throttle({ default: { ttl: 60000, limit: 30 } })
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: 10 * 1024 * 1024 },
    }),
  )
  uploadFile(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Req() request: AuthenticatedRequest,
    @UploadedFile() file?: UploadedMultipartFile,
  ) {
    return this.projectFilesService.uploadFile(projectId, request.user.sub, file);
  }

  @Get(':fileId/download')
  async downloadFile(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('fileId', ParseUUIDPipe) fileId: string,
    @Query('inline') inline: string | undefined,
    @Req() request: AuthenticatedRequest,
    @Res() response: Response,
  ) {
    const { file, buffer } = await this.projectFilesService.getFileForDownload(
      projectId,
      fileId,
      request.user.sub,
    );

    const headers = getDownloadResponseHeaders(
      file.mimeType || 'application/octet-stream',
      file.originalName,
      inline === '1',
    );

    response.setHeader('Content-Type', headers.contentType);
    response.setHeader('Content-Length', String(buffer.length));
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
    response.setHeader('Content-Disposition', headers.contentDisposition);
    response.send(buffer);
  }

  @Delete(':fileId')
  deleteFile(
    @Param('projectId', ParseUUIDPipe) projectId: string,
    @Param('fileId', ParseUUIDPipe) fileId: string,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.projectFilesService.deleteFile(
      projectId,
      fileId,
      request.user.sub,
    );
  }
}
