import { ForbiddenException, BadRequestException } from '@nestjs/common';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OrganizationRole } from '../organizations/entities/organization-member.entity.js';
import { ProjectRole } from '../projects/entities/project-member.entity.js';
import { ProjectFilesService } from './project-files.service.js';

describe('ProjectFilesService', () => {
  let tmpUploadDir: string;
  let originalUploadDir: string | undefined;

  const makeRepoMock = () => ({
    create: vi.fn((data: Record<string, unknown>) => ({ id: 'file-1', createdAt: new Date(), ...data })),
    save: vi.fn(async (entity: Record<string, unknown>) => ({ id: 'file-1', createdAt: new Date(), ...entity })),
    findOne: vi.fn(),
    find: vi.fn(),
    delete: vi.fn().mockResolvedValue({ affected: 1 }),
    update: vi.fn().mockResolvedValue({ affected: 1 }),
    createQueryBuilder: vi.fn(),
  });

  const accessService = {
    assertCanReadProject: vi.fn().mockResolvedValue({
      isPersonal: false,
      isPersonalOwner: false,
      orgMembership: { role: OrganizationRole.MEMBER },
      projectMembership: { role: ProjectRole.MEMBER },
    }),
  };

  beforeEach(async () => {
    originalUploadDir = process.env.UPLOAD_DIR;
    tmpUploadDir = await fs.mkdtemp(path.join(os.tmpdir(), 'tb-files-test-'));
    process.env.UPLOAD_DIR = tmpUploadDir;
  });

  afterEach(async () => {
    if (originalUploadDir === undefined) {
      delete process.env.UPLOAD_DIR;
    } else {
      process.env.UPLOAD_DIR = originalUploadDir;
    }
    await fs.rm(tmpUploadDir, { recursive: true, force: true });
    vi.clearAllMocks();
  });

  it('uploads, persists metadata, and serves a project file download', async () => {
    const repo = makeRepoMock();
    let savedRecord: Record<string, unknown> | null = null;
    repo.save.mockImplementation(async (entity) => {
      savedRecord = { ...entity, id: 'file-uuid-1', createdAt: new Date('2026-12-14T10:00:00Z') };
      return savedRecord;
    });
    repo.findOne.mockImplementation(async () => ({
      ...savedRecord,
      uploadedBy: { id: 'user-1', name: 'Alice', email: 'alice@example.com' },
    }));

    const service = new ProjectFilesService(repo as never, accessService as never);
    const uploaded = await service.uploadFile('proj-1', 'user-1', {
      originalname: 'roadmap.pdf',
      mimetype: 'application/pdf',
      size: 11,
      buffer: Buffer.from('hello world'),
    });

    expect(uploaded.originalName).toBe('roadmap.pdf');
    expect(uploaded.uploadedBy.name).toBe('Alice');
    expect(uploaded.messageId).toBeNull();

    const downloaded = await service.getFileForDownload('proj-1', 'file-uuid-1', 'user-1');
    expect(downloaded.buffer.toString('utf8')).toBe('hello world');
  });

  it('rejects empty or oversized files', async () => {
    const repo = makeRepoMock();
    const service = new ProjectFilesService(repo as never, accessService as never);

    await expect(service.uploadFile('proj-1', 'user-1', undefined)).rejects.toThrow(
      BadRequestException,
    );

    await expect(
      service.uploadFile('proj-1', 'user-1', {
        originalname: 'huge.bin',
        mimetype: 'application/octet-stream',
        size: 11 * 1024 * 1024,
        buffer: Buffer.alloc(1),
      }),
    ).rejects.toThrow(BadRequestException);
  });

  it('prevents non-uploader project members from deleting another user file', async () => {
    const repo = makeRepoMock();
    repo.findOne.mockResolvedValue({
      id: 'file-1',
      projectId: 'proj-1',
      uploadedById: 'other-user',
      storedName: 'abc.txt',
    });

    const service = new ProjectFilesService(repo as never, accessService as never);

    await expect(service.deleteFile('proj-1', 'file-1', 'user-1')).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('links uploaded files to a chat message', async () => {
    const repo = makeRepoMock();
    const rows = [
      {
        id: 'file-1',
        projectId: 'proj-1',
        uploadedById: 'user-1',
        messageId: null,
        originalName: 'spec.txt',
        mimeType: 'text/plain',
        sizeBytes: 24,
        createdAt: new Date(),
        uploadedBy: { id: 'user-1', name: 'Alice', email: 'alice@example.com' },
      },
    ];
    repo.find
      .mockResolvedValueOnce(rows)
      .mockResolvedValueOnce(rows.map((r) => ({ ...r, messageId: 'msg-1' })));

    const service = new ProjectFilesService(repo as never, accessService as never);
    const attached = await service.attachFilesToMessage('proj-1', 'user-1', 'msg-1', ['file-1']);

    expect(repo.update).toHaveBeenCalledWith(
      { id: expect.anything(), projectId: 'proj-1' },
      { messageId: 'msg-1' },
    );
    expect(attached).toHaveLength(1);
    expect(attached[0].messageId).toBe('msg-1');
  });
});
