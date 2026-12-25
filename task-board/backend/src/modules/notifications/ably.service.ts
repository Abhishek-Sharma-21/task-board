import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  createHttpClient,
  type PubSubHttpClient,
  type TokenRequest,
} from '@ably/pubsub-server';

export interface PublishedAblyNotification {
  channel: string;
  event: string;
  payload: Record<string, unknown>;
}

@Injectable()
export class AblyService {
  private readonly logger = new Logger(AblyService.name);
  private readonly client: PubSubHttpClient | null = null;
  public readonly configured: boolean;

  constructor(private readonly configService: ConfigService) {
    const apiKey = this.configService.get<string>('ABLY_API_KEY')?.trim();
    const isTest = this.configService.get<string>('NODE_ENV') === 'test';

    if (apiKey && !isTest) {
      this.client = createHttpClient({ key: apiKey });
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

  public getProjectChatChannelName(projectId: string): string {
    return `project:${projectId}:chat`;
  }

  async createProjectChatTokenRequest(
    projectId: string,
    userId: string,
  ): Promise<{
    configured: boolean;
    clientId: string;
    channelName?: string;
    tokenRequest?: TokenRequest;
  }> {
    if (!this.client) {
      return { configured: false, clientId: userId };
    }

    const channelName = this.getProjectChatChannelName(projectId);
    const tokenRequest = await this.client.auth.createTokenRequest({
      clientId: userId,
      capability: {
        [channelName]: ['subscribe', 'presence'],
      },
    });

    return {
      configured: true,
      clientId: userId,
      channelName,
      tokenRequest,
    };
  }

  async publishProjectMessage(
    projectId: string,
    payload: object,
    eventName = 'message',
  ): Promise<boolean> {
    if (!this.client) {
      return false;
    }

    const channelName = this.getProjectChatChannelName(projectId);
    try {
      await this.client.channels.get(channelName).publish(eventName, payload);
      return true;
    } catch (error) {
      this.logger.warn(
        `Failed to publish Ably chat ${eventName} on ${channelName}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return false;
    }
  }

  async createTokenRequest(userId: string): Promise<{
    configured: boolean;
    clientId: string;
    tokenRequest?: TokenRequest;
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
