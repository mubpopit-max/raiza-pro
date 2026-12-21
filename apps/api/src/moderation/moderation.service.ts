import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import {
  AccountRole, CommentStatus, ModerationAction, PostStatus, ReportStatus, ReportTargetType, UserStatus,
} from '@prisma/client';
import { PrismaService } from '../prisma/prisma.module';
import { CreateReportDto } from './dto/create-report.dto';
import { ModerationDecisionDto } from './dto/moderation-decision.dto';
import { ModerationQueueQueryDto } from './dto/moderation-queue-query.dto';

@Injectable()
export class ModerationService {
  constructor(private readonly prisma: PrismaService) {}

  async createReport(reporterId: string, dto: CreateReportDto) {
    if (dto.targetType === ReportTargetType.USER && dto.targetId === reporterId) {
      throw new BadRequestException('You cannot report your own account');
    }
    if (dto.targetType === ReportTargetType.POST) {
      const post = await this.prisma.post.findUnique({ where: { id: dto.targetId }, select: { authorId: true, status: true } });
      if (!post || post.status !== PostStatus.PUBLISHED) throw new NotFoundException('Post not found');
      if (post.authorId === reporterId) throw new BadRequestException('You cannot report your own post');
    } else if (dto.targetType === ReportTargetType.COMMENT) {
      const comment = await this.prisma.comment.findUnique({
        where: { id: dto.targetId },
        select: { authorId: true, status: true },
      });
      if (!comment || comment.status !== CommentStatus.PUBLISHED) throw new NotFoundException('Comment not found');
      if (comment.authorId === reporterId) throw new BadRequestException('You cannot report your own comment');
    } else {
      const user = await this.prisma.user.findUnique({ where: { id: dto.targetId }, select: { id: true } });
      if (!user) throw new NotFoundException('Account not found');
    }
    try {
      return await this.prisma.report.create({
        data: {
          reporterId,
          targetType: dto.targetType,
          targetId: dto.targetId,
          reason: dto.reason,
          details: dto.details?.trim() || null,
        },
        select: { id: true, targetType: true, targetId: true, reason: true, status: true, createdAt: true },
      });
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') {
        throw new ConflictException('You have already reported this item');
      }
      throw error;
    }
  }

  async listQueue(role: string, query: ModerationQueueQueryDto) {
    this.assertModerator(role);
    const rows = await this.prisma.report.findMany({
      where: { status: query.status ?? ReportStatus.OPEN },
      take: (query.limit ?? 20) + 1,
      ...(query.cursor ? { cursor: { id: query.cursor }, skip: 1 } : {}),
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      include: {
        reporter: { select: { id: true, username: true, displayName: true } },
      },
    });
    const hasMore = rows.length > (query.limit ?? 20);
    const items = hasMore ? rows.slice(0, query.limit ?? 20) : rows;
    return { items, nextCursor: hasMore ? items[items.length - 1]?.id ?? null : null };
  }

  async claim(role: string, moderatorId: string, reportId: string) {
    this.assertModerator(role);
    const report = await this.prisma.report.findUnique({
      where: { id: reportId },
      select: { id: true, status: true, reviewerId: true },
    });
    if (!report) throw new NotFoundException('Report not found');
    if (report.status !== ReportStatus.OPEN || report.reviewerId) {
      throw new ConflictException('Report is already claimed or no longer open');
    }
    const result = await this.prisma.report.updateMany({
      where: { id: reportId, status: ReportStatus.OPEN, reviewerId: null },
      data: { status: ReportStatus.REVIEWING, reviewerId: moderatorId },
    });
    if (!result.count) throw new ConflictException('Report was claimed by another moderator');
    return { reportId, status: ReportStatus.REVIEWING };
  }

  async decide(role: string, moderatorId: string, reportId: string, dto: ModerationDecisionDto) {
    this.assertModerator(role);
    const report = await this.prisma.report.findUnique({ where: { id: reportId } });
    if (!report) throw new NotFoundException('Report not found');
    if (report.status === ReportStatus.RESOLVED || report.status === ReportStatus.DISMISSED) {
      throw new ConflictException('This report has already been closed');
    }
    if (report.reviewerId && report.reviewerId !== moderatorId && role !== AccountRole.ADMIN) {
      throw new ForbiddenException('This report is assigned to another moderator');
    }
    this.assertActionMatchesTarget(report.targetType, dto.action);
    const nextReportStatus = dto.action === ModerationAction.DISMISS_REPORT ? ReportStatus.DISMISSED : ReportStatus.RESOLVED;
    await this.prisma.$transaction(async (tx) => {
      switch (dto.action) {
        case ModerationAction.HIDE_POST:
          await tx.post.update({ where: { id: report.targetId }, data: { status: PostStatus.HIDDEN } });
          break;
        case ModerationAction.REMOVE_POST:
          await tx.post.update({ where: { id: report.targetId }, data: { status: PostStatus.REMOVED } });
          break;
        case ModerationAction.RESTORE_POST:
          await tx.post.update({ where: { id: report.targetId }, data: { status: PostStatus.PUBLISHED } });
          break;
        case ModerationAction.HIDE_COMMENT:
          await tx.comment.update({ where: { id: report.targetId }, data: { status: CommentStatus.HIDDEN } });
          break;
        case ModerationAction.REMOVE_COMMENT:
          await tx.comment.update({ where: { id: report.targetId }, data: { status: CommentStatus.REMOVED } });
          break;
        case ModerationAction.SUSPEND_USER: {
          if (report.targetId === moderatorId) throw new ForbiddenException('You cannot suspend your own account');
          const targetUser = await tx.user.findUnique({
            where: { id: report.targetId },
            select: { role: true, status: true },
          });
          if (!targetUser) throw new NotFoundException('Account not found');
          if ((targetUser.role === AccountRole.ADMIN || targetUser.role === AccountRole.MODERATOR) && role !== AccountRole.ADMIN) {
            throw new ForbiddenException('Only an administrator can suspend a moderator or administrator');
          }
          if (targetUser.status === UserStatus.DELETED) throw new BadRequestException('Deleted accounts cannot be suspended');
          await tx.user.update({ where: { id: report.targetId }, data: { status: UserStatus.SUSPENDED } });
          await tx.refreshSession.updateMany({
            where: { userId: report.targetId, revokedAt: null },
            data: { revokedAt: new Date() },
          });
          break;
        }
        case ModerationAction.DISMISS_REPORT:
          break;
      }
      await tx.report.update({
        where: { id: reportId },
        data: { status: nextReportStatus, reviewerId: moderatorId, resolutionNote: dto.note?.trim() || null },
      });
      await tx.moderationLog.create({
        data: {
          moderatorId,
          reportId,
          targetType: report.targetType,
          targetId: report.targetId,
          action: dto.action,
          note: dto.note?.trim() || null,
        },
      });
    });
    return { reportId, status: nextReportStatus, action: dto.action };
  }

  private assertModerator(role: string) {
    if (role !== AccountRole.MODERATOR && role !== AccountRole.ADMIN) {
      throw new ForbiddenException('Moderator access required');
    }
  }

  private assertActionMatchesTarget(targetType: ReportTargetType, action: ModerationAction) {
    if (action === ModerationAction.DISMISS_REPORT) return;
    const valid =
      (targetType === ReportTargetType.POST && ([ModerationAction.HIDE_POST, ModerationAction.REMOVE_POST, ModerationAction.RESTORE_POST] as ModerationAction[]).includes(action)) ||
      (targetType === ReportTargetType.COMMENT && ([ModerationAction.HIDE_COMMENT, ModerationAction.REMOVE_COMMENT] as ModerationAction[]).includes(action)) ||
      (targetType === ReportTargetType.USER && action === ModerationAction.SUSPEND_USER);
    if (!valid) throw new BadRequestException('This moderation action does not match the report target type');
  }
}
