import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThan, Repository } from 'typeorm';

import { AiConversation } from './entities/ai-conversation.entity.js';

@Injectable()
export class AiCleanupService {
  private readonly logger = new Logger(AiCleanupService.name);

  constructor(
    @InjectRepository(AiConversation)
    private readonly conversationRepository: Repository<AiConversation>,
  ) {}

  @Cron(CronExpression.EVERY_HOUR)
  async deleteExpiredConversations(): Promise<void> {
    const expiryDate = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    const result = await this.conversationRepository.delete({
      createdAt: LessThan(expiryDate),
    });

    if (result.affected && result.affected > 0) {
      this.logger.log(`Deleted ${result.affected} expired AI conversations.`);
    }
  }
}
