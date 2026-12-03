import crypto from 'crypto';
import { ApplicationRepository } from './application.repository.js';
import { ApplicationDocument } from './application.schema.js';
import { CreateApplicationInput, UpdateApplicationInput } from './application.types.js';
import { ConflictError, NotFoundError, ValidationError } from '../../utils/errors.js';
import { PaginatedResult, QueryOptions } from '../../core/database/base-tenant.repository.js';
import { TemplateService } from '../templates/template.service.js';
import { ActivityLogService } from '../activity-logs/activity-log.service.js';

export interface PingResult {
  success: boolean;
  statusCode?: number;
  latencyMs: number;
  message: string;
  testedUrl: string;
}

export class ApplicationService {
  private readonly templateService = new TemplateService();

  constructor(private readonly appRepo: ApplicationRepository = new ApplicationRepository()) {}

  private generateSlug(name: string): string {
    const base = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 30);
    const suffix = crypto.randomBytes(3).toString('hex');
    return `app_${base}_${suffix}`;
  }

  private generateApiKey(): string {
    return `app_live_${crypto.randomBytes(24).toString('hex')}`;
  }

  private generateWebhookSecret(): string {
    return `whsec_${crypto.randomBytes(24).toString('hex')}`;
  }

  public async createApplication(input: CreateApplicationInput): Promise<ApplicationDocument> {
    const appId = this.generateSlug(input.name);
    const existing = await this.appRepo.findByAppId(appId);
    if (existing) {
      throw new ConflictError(`Application with ID "${appId}" already exists.`);
    }

    const apiKey = this.generateApiKey();
    const webhookSecret = this.generateWebhookSecret();

    const created = await this.appRepo.create({
      name: input.name,
      appId,
      apiKey,
      webhookSecret,
      callbackUrl: input.callbackUrl || undefined,
      description: input.description,
      subscribedEvents: input.subscribedEvents || [
        'messages.sent',
        'messages.delivered',
        'messages.read',
        'messages.failed'
      ],
      templateKeywords: input.templateKeywords || [],
      rateLimitPerMinute: input.rateLimitPerMinute ?? 120,
      isActive: true,
      lastPingStatus: 'pending'
    });

    // Auto-link existing Meta templates matching this application's keywords
    if (created.templateKeywords && created.templateKeywords.length > 0) {
      try {
        await this.templateService.reTagTemplatesForApplication(created.appId, created.templateKeywords);
      } catch {
        // Non-blocking while Templates module is not yet active
      }
    }

    return created;
  }

  public async getApplicationStats(appIds?: string[]): Promise<{
    total: number;
    active: number;
    inactive: number;
    verified: number;
  }> {
    return this.appRepo.getStats(appIds);
  }

  public async getApplicationById(id: string): Promise<ApplicationDocument> {
    const app = await this.appRepo.findById(id);
    if (!app) {
      throw new NotFoundError('Application');
    }
    return app;
  }

  public async listApplications(
    filter: { search?: string; isActive?: boolean; appIds?: string[] } = {},
    options: QueryOptions = {}
  ): Promise<PaginatedResult<ApplicationDocument>> {
    const queryFilter: Record<string, unknown> = {};

    if (filter.isActive !== undefined) {
      queryFilter.isActive = filter.isActive;
    }

    if (filter.appIds !== undefined) {
      queryFilter.appId = { $in: filter.appIds };
    }

    if (filter.search) {
      queryFilter.$or = [
        { name: { $regex: filter.search, $options: 'i' } },
        { appId: { $regex: filter.search, $options: 'i' } },
        { callbackUrl: { $regex: filter.search, $options: 'i' } }
      ];
    }

    return this.appRepo.find(queryFilter, options);
  }

  public async updateApplication(id: string, input: UpdateApplicationInput): Promise<ApplicationDocument> {
    await this.getApplicationById(id);
    const updated = await this.appRepo.updateById(id, input);
    if (!updated) {
      throw new NotFoundError('Application');
    }

    if (input.templateKeywords && input.templateKeywords.length > 0) {
      await this.templateService.reTagTemplatesForApplication(updated.appId, input.templateKeywords);
    }

    return updated;
  }

  public async regenerateApiKey(id: string): Promise<{ apiKey: string }> {
    const app = await this.getApplicationById(id);
    const newKey = this.generateApiKey();
    await this.appRepo.updateById(id, { apiKey: newKey });
    return { apiKey: newKey };
  }

  public async regenerateWebhookSecret(id: string): Promise<{ webhookSecret: string }> {
    const app = await this.getApplicationById(id);
    const newSecret = this.generateWebhookSecret();
    await this.appRepo.updateById(id, { webhookSecret: newSecret });
    return { webhookSecret: newSecret };
  }

  public async pingTest(id: string, overrideUrl?: string): Promise<PingResult> {
    const app = await this.getApplicationById(id);
    const targetUrl = overrideUrl || app.callbackUrl;

    if (!targetUrl) {
      throw new ValidationError('No callback URL configured for this application to ping test.');
    }

    const payload = JSON.stringify({
      event: 'ping',
      timestamp: new Date().toISOString(),
      appId: app.appId,
      message: 'TTM Message Hub Webhook Verification Ping'
    });

    const hmac = crypto
      .createHmac('sha256', app.webhookSecret)
      .update(payload)
      .digest('hex');

    const startTime = Date.now();
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 8000);

      const response = await fetch(targetUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Hub-Signature-256': `sha256=${hmac}`,
          'User-Agent': 'TTM-Message-Hub-Webhook/1.0'
        },
        body: payload,
        signal: controller.signal
      });

      clearTimeout(timeoutId);
      const latencyMs = Date.now() - startTime;
      const success = response.ok;

      await this.appRepo.updateById(id, {
        lastPingStatus: success ? 'success' : 'failed',
        lastPingAt: new Date()
      });

      const msg = success
        ? `Webhook ping responded with HTTP ${response.status} in ${latencyMs}ms`
        : `Webhook server responded with HTTP error ${response.status}`;

      ActivityLogService.record({
        level: success ? 'INFO' : 'ERROR',
        stage: 'PING_TEST',
        event: success ? 'Webhook Ping Passed' : 'Webhook Ping Failed',
        message: msg,
        applicationId: app.appId,
        applicationName: app.name,
        httpStatus: response.status,
        latencyMs,
        code: success ? 'OK' : `HTTP_${response.status}`,
        metadata: { testedUrl: targetUrl }
      });

      return {
        success,
        statusCode: response.status,
        latencyMs,
        message: msg,
        testedUrl: targetUrl
      };
    } catch (err: any) {
      const latencyMs = Date.now() - startTime;
      await this.appRepo.updateById(id, {
        lastPingStatus: 'failed',
        lastPingAt: new Date()
      });

      const msg =
        err.name === 'AbortError' ? 'Webhook endpoint timed out after 8s' : err.message || 'Connection refused';

      ActivityLogService.record({
        level: 'ERROR',
        stage: 'PING_TEST',
        event: 'Webhook Ping Error',
        message: msg,
        applicationId: app.appId,
        applicationName: app.name,
        latencyMs,
        code: err.name === 'AbortError' ? 'TIMEOUT' : 'CONNECTION_REFUSED',
        metadata: { testedUrl: targetUrl }
      });

      return {
        success: false,
        latencyMs,
        message: msg,
        testedUrl: targetUrl
      };
    }
  }

  public async deleteApplication(id: string): Promise<void> {
    await this.getApplicationById(id);
    await this.appRepo.softDeleteById(id);
  }
}
