import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as Ably from 'ably';

export interface PublishedAblyNotification {
  channel: string;
  event: string;
  payload: Record<string, unknown>;
}

@Injectable()
export class AblyService {
  private readonly logger = new Logger(AblyService.name);
  private readonly client: Ably.Rest | null = null;
  public readonly configured: boolean;

  constructor(private readonly configService: ConfigService) {
    const apiKey = this.configService.get<string>('ABLY_API_KEY')?.trim();
    const isTest = this.configService.get<string>('NODE_ENV') === 'test';

    if (apiKey && !isTest) {
      this.client = new Ably.Rest({ key: apiKey });
      this.configured = true;
    } else {
      this.configured = false;
      if (!isTest) {
        this.logger.log(
          'ABLY_API_KEY is not set; live Ably push is disabled (in-app notifications still persist in PostgreSQL).',
        );
      }
    }
  }

  public getUserChannelName(userId: string): string {
    return `user:${userId}:notifications`;
  }

  async createTokenRequest(userId: string): Promise<{
    configured: boolean;
    clientId: string;
    tokenRequest?: Ably.TokenRequest;
  }> {
    if (!this.client) {
      return { configured: false, clientId: userId };
    }

    const channelName = this.getUserChannelName(userId);
    const tokenRequest = await this.client.auth.createTokenRequest({
      clientId: userId,
      capability: {
        [channelName]: ['subscribe'],
      },
    });

    return {
      configured: true,
      clientId: userId,
      tokenRequest,
    };
  }

  async publishNotification(
    recipientId: string,
    payload: Record<string, unknown>,
  ): Promise<boolean> {
    if (!this.client) {
      return false;
    }

    const channelName = this.getUserChannelName(recipientId);
    try {
      await this.client.channels.get(channelName).publish('notification', payload);
      return true;
    } catch (error) {
      this.logger.warn(
        `Failed to publish Ably notification on ${channelName}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return false;
    }
  }
}
