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

    const dispositionType = inline === '1' ? 'inline' : 'attachment';
    const safeName = file.originalName.replace(/["\\\r\n]/g, '_');

    response.setHeader('Content-Type', file.mimeType || 'application/octet-stream');
    response.setHeader('Content-Length', String(buffer.length));
    response.setHeader(
      'Content-Disposition',
      `${dispositionType}; filename="${safeName}"`,
    );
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
