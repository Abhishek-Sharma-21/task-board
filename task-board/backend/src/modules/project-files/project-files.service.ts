import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { In, Repository } from 'typeorm';

import { OrganizationRole } from '../organizations/entities/organization-member.entity.js';
import { ProjectRole } from '../projects/entities/project-member.entity.js';
import { ProjectAccessService } from '../projects/project-access.service.js';
import { ProjectFile } from './entities/project-file.entity.js';

export interface UploadedMultipartFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

export interface FormattedProjectFile {
  id: string;
  projectId: string;
  messageId: string | null;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: Date;
  uploadedBy: {
    id: string;
    name: string;
    email: string;
  };
}

const MAX_FILE_BYTES = 10 * 1024 * 1024;

function sanitizeOriginalName(raw: string): string {
  const base = path.basename(raw || 'file').replace(/[\r\n\0]/g, '_').trim();
  return base.slice(0, 255) || 'file';
}

@Injectable()
export class ProjectFilesService {
  private readonly uploadsRoot = path.resolve(
    process.env.UPLOAD_DIR || path.join(process.cwd(), 'uploads'),
  );

  constructor(
    @InjectRepository(ProjectFile)
    private readonly fileRepo: Repository<ProjectFile>,
    private readonly projectAccessService: ProjectAccessService,
  ) {}

  private resolveProjectFilePath(projectId: string, storedName: string): string {
    const projectDir = path.resolve(this.uploadsRoot, 'projects', projectId);
    const fullPath = path.resolve(projectDir, path.basename(storedName));
    if (!fullPath.startsWith(`${projectDir}${path.sep}`)) {
      throw new BadRequestException('Invalid file path');
    }
    return fullPath;
  }

  public formatFile(file: ProjectFile): FormattedProjectFile {
    return {
      id: file.id,
      projectId: file.projectId,
      messageId: file.messageId ?? null,
      originalName: file.originalName,
      mimeType: file.mimeType,
      sizeBytes: file.sizeBytes,
      createdAt: file.createdAt,
      uploadedBy: {
        id: file.uploadedBy?.id ?? file.uploadedById,
        name: file.uploadedBy?.name ?? 'Member',
        email: file.uploadedBy?.email ?? '',
      },
    };
  }

  async listFiles(
    projectId: string,
    userId: string,
    page = 1,
    limit = 50,
    search?: string,
  ) {
    await this.projectAccessService.assertCanReadProject(projectId, userId);

    const safeLimit = Math.min(Math.max(Number(limit) || 50, 1), 100);
    const safePage = Math.max(Number(page) || 1, 1);

    const qb = this.fileRepo
      .createQueryBuilder('file')
      .leftJoinAndSelect('file.uploadedBy', 'uploadedBy')
      .where('file.projectId = :projectId', { projectId });

    if (search?.trim()) {
      qb.andWhere('LOWER(file.originalName) LIKE :search', {
        search: `%${search.trim().toLowerCase()}%`,
      });
    }

    qb.orderBy('file.createdAt', 'DESC')
      .skip((safePage - 1) * safeLimit)
      .take(safeLimit);

    const [rows, total] = await qb.getManyAndCount();

    return {
      data: rows.map((row) => this.formatFile(row)),
      pagination: {
        total,
        page: safePage,
        limit: safeLimit,
        totalPages: Math.max(1, Math.ceil(total / safeLimit)),
      },
    };
  }

  async uploadFile(
    projectId: string,
    userId: string,
    file?: UploadedMultipartFile,
  ): Promise<FormattedProjectFile> {
    await this.projectAccessService.assertCanWriteTasks(
      projectId,
      userId,
      'canCreate',
    );

    if (!file || !file.buffer || file.size <= 0) {
      throw new BadRequestException('A non-empty file is required');
    }
    if (file.size > MAX_FILE_BYTES) {
      throw new BadRequestException('File exceeds maximum 10 MB limit');
    }

    const safeName = sanitizeOriginalName(file.originalname);
    const ext = path.extname(safeName).slice(0, 20);
    const storedName = `${randomUUID()}${ext}`;
    const fullPath = this.resolveProjectFilePath(projectId, storedName);

    await fs.mkdir(path.dirname(fullPath), { recursive: true });
    await fs.writeFile(fullPath, file.buffer);

    const entity = this.fileRepo.create({
      projectId,
      uploadedById: userId,
      messageId: null,
      originalName: safeName,
      storedName,
      mimeType: (file.mimetype || 'application/octet-stream').slice(0, 160),
      sizeBytes: file.size,
    });

    const saved = await this.fileRepo.save(entity);
    const loaded = await this.fileRepo.findOne({
      where: { id: saved.id },
      relations: { uploadedBy: true },
    });

    return this.formatFile(loaded ?? saved);
  }

  async getFileForDownload(
    projectId: string,
    fileId: string,
    userId: string,
  ): Promise<{ file: ProjectFile; buffer: Buffer }> {
    await this.projectAccessService.assertCanReadProject(projectId, userId);

    const file = await this.fileRepo.findOne({
      where: { id: fileId, projectId },
    });
    if (!file) {
      throw new NotFoundException('File not found');
    }

    const fullPath = this.resolveProjectFilePath(projectId, file.storedName);
    try {
      const buffer = await fs.readFile(fullPath);
      return { file, buffer };
    } catch {
      throw new NotFoundException('Stored file content is unavailable');
    }
  }

  async deleteFile(projectId: string, fileId: string, userId: string) {
    const ctx = await this.projectAccessService.assertCanWriteTasks(
      projectId,
      userId,
      'canDelete',
    );

    const file = await this.fileRepo.findOne({
      where: { id: fileId, projectId },
    });
    if (!file) {
      throw new NotFoundException('File not found');
    }

    const isUploader = file.uploadedById === userId;
    const isAdminOrManager =
      ctx.isPersonalOwner ||
      (ctx.orgMembership &&
        [OrganizationRole.OWNER, OrganizationRole.ADMIN].includes(
          ctx.orgMembership.role,
        )) ||
      (ctx.projectMembership &&
        [ProjectRole.MANAGER, ProjectRole.ADMIN].includes(
          ctx.projectMembership.role,
        ));

    if (
      !ctx.isPersonal &&
      !isUploader &&
      !isAdminOrManager
    ) {
      throw new ForbiddenException(
        'Only the uploader or a project manager can delete this file',
      );
    }

    await this.fileRepo.delete({ id: file.id, projectId });

    const fullPath = this.resolveProjectFilePath(projectId, file.storedName);
    await fs.unlink(fullPath).catch(() => undefined);

    return { message: 'File deleted', id: file.id };
  }

  async attachFilesToMessage(
    projectId: string,
    userId: string,
    messageId: string,
    fileIds: string[],
  ): Promise<FormattedProjectFile[]> {
    await this.projectAccessService.assertCanWriteTasks(
      projectId,
      userId,
      'canCreate',
    );
    const uniqueIds = Array.from(new Set(fileIds.filter(Boolean)));
    if (uniqueIds.length === 0) return [];

    const files = await this.fileRepo.find({
      where: { id: In(uniqueIds), projectId },
      relations: { uploadedBy: true },
    });

    if (files.length !== uniqueIds.length) {
      throw new BadRequestException('One or more attached files were not found in this project');
    }

    const unauthorized = files.some((f) => f.uploadedById !== userId);
    if (unauthorized) {
      throw new ForbiddenException('You can only attach files you uploaded');
    }

    await this.fileRepo.update(
      { id: In(uniqueIds), projectId },
      { messageId },
    );

    const updated = await this.fileRepo.find({
      where: { id: In(uniqueIds), projectId },
      relations: { uploadedBy: true },
      order: { createdAt: 'ASC' },
    });

    return updated.map((f) => this.formatFile(f));
  }
}
