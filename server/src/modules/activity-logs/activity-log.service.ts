import { ActivityLogLevel, ActivityLogModel, ActivityLogStage } from './activity-log.schema.js';
import { tenantContext } from '../../core/database/tenant-context.js';
import { getScopedModel } from '../../core/database/tenant-db.manager.js';

export interface RecordActivityLogInput {
  level?: ActivityLogLevel;
  stage: ActivityLogStage;
  event: string;
  message: string;
  requestId?: string;
  applicationId?: string;
  applicationName?: string;
  phone?: string;
  templateName?: string;
  wamid?: string;
  latencyMs?: number;
  httpStatus?: number;
  code?: string;
  metadata?: Record<string, unknown>;
}

export interface ListActivityLogsQuery {
  page?: number;
  limit?: number;
  level?: string;
  stage?: string;
  applicationId?: string;
  search?: string;
  startDate?: string;
  endDate?: string;
  allowedAppIds?: string[] | null;
}

export class ActivityLogService {
  /**
   * Non-blocking fire-and-forget logger for runtime events inside the active tenant DB.
   */
  public static record(input: RecordActivityLogInput): void {
    try {
      const dbName = tenantContext.getDbName();
      const tenantId = tenantContext.getTenantId();
      if (!dbName || !tenantId || tenantId === 'system_root') return;

      const model = getScopedModel(ActivityLogModel, dbName);
      const requestId = input.requestId || tenantContext.getRequestId();

      void model
        .create({
          tenantId,
          requestId,
          level: input.level || 'INFO',
          stage: input.stage,
          event: input.event,
          message: input.message,
          applicationId: input.applicationId,
          applicationName: input.applicationName,
          phone: input.phone,
          templateName: input.templateName,
          wamid: input.wamid,
          latencyMs: input.latencyMs,
          httpStatus: input.httpStatus,
          code: input.code,
          metadata: input.metadata
        })
        .catch((err) => {
          console.warn('[ActivityLogService] Failed to persist log:', err?.message);
        });
    } catch {
      // Never allow activity logging to interrupt main request or webhook execution
    }
  }

  private buildFilter(query: ListActivityLogsQuery): Record<string, unknown> {
    const filter: Record<string, unknown> = {};

    if (query.startDate || query.endDate) {
      const createdAt: Record<string, Date> = {};
      if (query.startDate) createdAt.$gte = new Date(query.startDate);
      if (query.endDate) createdAt.$lte = new Date(query.endDate);
      filter.createdAt = createdAt;
    }

    if (query.level && query.level !== 'ALL') {
      filter.level = query.level;
    }

    if (query.stage && query.stage !== 'ALL') {
      filter.stage = query.stage;
    }

    if (query.allowedAppIds && query.allowedAppIds.length > 0) {
      if (query.applicationId && query.applicationId !== 'ALL') {
        filter.applicationId = query.allowedAppIds.includes(query.applicationId)
          ? query.applicationId
          : '__NO_ACCESS__';
      } else {
        filter.$or = [
          { applicationId: { $in: query.allowedAppIds } },
          { applicationId: { $exists: false } },
          { applicationId: null }
        ];
      }
    } else if (query.applicationId && query.applicationId !== 'ALL') {
      filter.applicationId = query.applicationId;
    }

    const search = query.search?.trim();
    if (search) {
      const regex = new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      const searchConditions = [
        { requestId: regex },
        { phone: regex },
        { templateName: regex },
        { event: regex },
        { message: regex },
        { code: regex },
        { applicationName: regex }
      ];
      if (filter.$or) {
        filter.$and = [{ $or: filter.$or }, { $or: searchConditions }];
        delete filter.$or;
      } else {
        filter.$or = searchConditions;
      }
    }

    return filter;
  }

  public async listLogs(query: ListActivityLogsQuery) {
    const dbName = tenantContext.getDbName();
    const model = getScopedModel(ActivityLogModel, dbName);

    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(query.limit) || 25));
    const skip = (page - 1) * limit;
    const filter = this.buildFilter(query);

    const [items, total] = await Promise.all([
      model.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      model.countDocuments(filter)
    ]);

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit))
    };
  }

  public async getStats(query: ListActivityLogsQuery) {
    const dbName = tenantContext.getDbName();
    const model = getScopedModel(ActivityLogModel, dbName);
    const filter = this.buildFilter({ ...query, level: undefined });

    const grouped = await model.aggregate([
      { $match: filter },
      { $group: { _id: '$level', count: { $sum: 1 } } }
    ]);

    const counts: Record<string, number> = { INFO: 0, WARN: 0, ERROR: 0 };
    for (const row of grouped) {
      if (row._id) counts[String(row._id)] = row.count;
    }

    return {
      total: counts.INFO + counts.WARN + counts.ERROR,
      info: counts.INFO,
      warn: counts.WARN,
      error: counts.ERROR
    };
  }

  public async getTraceByRequestId(requestId: string) {
    const dbName = tenantContext.getDbName();
    const model = getScopedModel(ActivityLogModel, dbName);
    return model.find({ requestId }).sort({ createdAt: 1 }).lean();
  }
}
