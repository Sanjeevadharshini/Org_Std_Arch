import { BotFlowRepository } from './bot-flow.repository.js';
import { BotFlowDocument } from './bot-flow.schema.js';
import {
  CreateBotFlowDTO,
  UpdateBotFlowDTO,
  BotFlowQueryFilters
} from './bot-flow.types.js';
import { QueryOptions, PaginatedResult } from '../../core/database/base-tenant.repository.js';
import { tenantContext } from '../../core/database/tenant-context.js';
import { NotFoundError, ConflictError } from '../../utils/errors.js';

export class BotFlowService {
  constructor(private readonly flowRepo: BotFlowRepository = new BotFlowRepository()) {}

  /**
   * List flows with filters, pagination, and role-based application scoping
   */
  public async listBotFlows(
    filters: BotFlowQueryFilters = {},
    options: QueryOptions = {},
    allowedAppIds?: string[]
  ): Promise<PaginatedResult<BotFlowDocument>> {
    const isSuper = tenantContext.isSuperAdmin();
    const queryFilter: Record<string, unknown> = {};

    if (filters.category && filters.category !== 'ALL') {
      queryFilter.category = filters.category;
    }

    if (filters.status && filters.status !== 'ALL') {
      queryFilter.status = filters.status;
    }

    if (filters.isActive !== undefined) {
      queryFilter.isActive = filters.isActive;
    }

    if (filters.isDraft !== undefined) {
      queryFilter.isDraft = filters.isDraft;
    }

    if (filters.search) {
      const searchRegex = { $regex: filters.search, $options: 'i' };
      queryFilter.$or = [
        { name: searchRegex },
        { description: searchRegex },
        { metaTemplateName: searchRegex }
      ];
    }

    // Role-based or user-filtered application scoping
    if (filters.applicationId && filters.applicationId !== 'ALL') {
      queryFilter.applicationId = filters.applicationId;
    } else if (!isSuper && allowedAppIds && allowedAppIds.length > 0) {
      queryFilter.$or = [
        { applicationId: { $in: allowedAppIds } },
        { applicationId: 'GLOBAL' }
      ];
    }

    const result = await this.flowRepo.find(queryFilter, options);
    return result;
  }

  /**
   * Fetch a single bot flow by MongoDB ID or unique flowId
   */
  public async getBotFlowById(idOrFlowId: string): Promise<BotFlowDocument> {
    let flow: BotFlowDocument | null = null;

    if (idOrFlowId.match(/^[0-9a-fA-F]{24}$/)) {
      flow = await this.flowRepo.findById(idOrFlowId);
    }

    if (!flow) {
      flow = await this.flowRepo.findByFlowId(idOrFlowId);
    }

    if (!flow) {
      throw new NotFoundError(`Bot Flow "${idOrFlowId}"`);
    }

    return flow;
  }

  /**
   * Create a new bot flow with 1-to-1 Meta Template uniqueness lock
   */
  public async createBotFlow(data: CreateBotFlowDTO): Promise<BotFlowDocument> {
    // 1-to-1 Meta Template Lock Check
    const existing = await this.flowRepo.findByMetaTemplateName(data.metaTemplateName);
    if (existing) {
      throw new ConflictError(
        `A bot flow is already linked to Meta template "${data.metaTemplateName}". Under WhatsApp 24h interactive rules, each template can have exactly one automated reply flow.`
      );
    }

    const flowId = `flow_${data.category.toLowerCase()}_${Date.now().toString(36)}`;

    return this.flowRepo.create({
      ...data,
      flowId,
      status: data.isDraft ? 'DRAFT' : data.status || 'ACTIVE',
      isDraft: data.isDraft ?? false,
      isActive: data.isActive ?? true,
      buttons: data.buttons || []
    });
  }

  /**
   * Update an existing bot flow
   */
  public async updateBotFlow(id: string, data: UpdateBotFlowDTO): Promise<BotFlowDocument> {
    const existing = await this.getBotFlowById(id);

    // If changing metaTemplateName, check conflict
    if (data.metaTemplateName && data.metaTemplateName !== existing.metaTemplateName) {
      const conflict = await this.flowRepo.findByMetaTemplateName(data.metaTemplateName);
      if (conflict && conflict._id.toString() !== existing._id.toString()) {
        throw new ConflictError(
          `Another bot flow is already linked to Meta template "${data.metaTemplateName}".`
        );
      }
    }

    const updated = await this.flowRepo.updateById(existing._id.toString(), {
      ...data,
      ...(data.status !== undefined ? { status: data.status } : {}),
      ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
      ...(data.isDraft !== undefined
        ? { status: data.isDraft ? 'DRAFT' : 'ACTIVE' }
        : {})
    });

    if (!updated) {
      throw new NotFoundError(`Bot Flow "${id}"`);
    }

    return updated;
  }

  /**
   * Soft-delete a bot flow
   */
  public async deleteBotFlow(id: string): Promise<boolean> {
    const existing = await this.getBotFlowById(id);
    const deleted = await this.flowRepo.softDeleteById(existing._id.toString());
    return Boolean(deleted);
  }
}
