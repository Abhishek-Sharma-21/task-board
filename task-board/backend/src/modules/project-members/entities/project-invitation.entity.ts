import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { InvitationStatus } from '../../organizations/entities/organization-invitation.entity.js';
import { Project } from '../../projects/entities/project.entity.js';
import { ProjectRole } from '../../projects/entities/project-member.entity.js';
import { UserEntity } from '../../user/entities/user.entity.js';

@Entity({ name: 'project_invitations' })
@Index(['projectId', 'invitedEmail'])
export class ProjectInvitation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  projectId: string;

  @ManyToOne(() => Project, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'projectId' })
  project: Project;

  @Column({ type: 'varchar', length: 255 })
  invitedEmail: string;

  @Index('IDX_project_invitations_token_hash', {
    unique: true,
    where: '"tokenHash" IS NOT NULL',
  })
  @Column({ type: 'varchar', length: 64, nullable: true })
  tokenHash: string | null;

  @Column({ type: 'uuid', nullable: true, default: null })
  invitedUserId: string | null;

  @ManyToOne(() => UserEntity, { nullable: true, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'invitedUserId' })
  invitedUser: UserEntity | null;

  @Column({ type: 'uuid' })
  invitedById: string;

  @ManyToOne(() => UserEntity, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'invitedById' })
  invitedBy: UserEntity;

  @Column({
    type: 'enum',
    enum: ProjectRole,
    enumName: 'project_members_role_enum',
    default: ProjectRole.MEMBER,
  })
  role: ProjectRole;

  @Column({ type: 'boolean', default: true })
  canRead: boolean;

  @Column({ type: 'boolean', default: true })
  canCreate: boolean;

  @Column({ type: 'boolean', default: true })
  canEdit: boolean;

  @Column({ type: 'boolean', default: true })
  canDelete: boolean;

  @Column({
    type: 'enum',
    enum: InvitationStatus,
    enumName: 'organization_invitations_status_enum',
    default: InvitationStatus.PENDING,
  })
  status: InvitationStatus;

  @Column({ type: 'timestamp' })
  expiresAt: Date;

  @Column({ type: 'timestamp', nullable: true, default: null })
  respondedAt: Date | null;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
