import mongoose, { Connection, Model } from 'mongoose';

export const TENANT_DB_PREFIX = 'ttm_message_';
export const TENANT_DB_SUFFIX = '_hub';

/**
 * Normalizes a tenant keyword/slug into a Mongo-safe lowercase identifier.
 * Converts hyphens/spaces to underscores so DB names remain consistent.
 */
export function normalizeTenantKeyword(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
    .replace(/[^a-z0-9_]/g, '')
    .replace(/^_+|_+$/g, '');
}

/**
 * Builds the dedicated database name for a tenant from its normalized keyword.
 * Format: ttm_message_<keyword>_hub
 */
export function buildTenantDbName(keyword: string): string {
  const normalized = normalizeTenantKeyword(keyword);
  return `${TENANT_DB_PREFIX}${normalized}${TENANT_DB_SUFFIX}`;
}

/**
 * Returns the master control-plane MongoDB connection.
 */
export function getMasterConnection(): Connection {
  return mongoose.connection;
}

/**
 * Returns a cached Mongoose Connection for a dedicated tenant DB,
 * or falls back to the master connection when no dbName is supplied.
 */
export function getTenantConnection(dbName?: string): Connection {
  if (!dbName || dbName === mongoose.connection.name) {
    return mongoose.connection;
  }
  return mongoose.connection.useDb(dbName, { useCache: true });
}

const initializedTenantIndexes = new Set<string>();

/**
 * Resolves a Mongoose Model bound to either the specified dedicated DB
 * or the master database connection. Reuses schemas cleanly via Mongoose's
 * cached connection registry, and ensures tenant-only indexes are created
 * inside the dedicated tenant database without polluting Master DB.
 */
export function getScopedModel<T>(baseModel: Model<T>, dbName?: string): Model<T> {
  const conn = getTenantConnection(dbName);
  if (conn === mongoose.connection) {
    return baseModel;
  }
  const scopedModel = conn.model(baseModel.modelName, baseModel.schema as never) as unknown as Model<T>;
  const cacheKey = `${dbName}:${baseModel.modelName}`;
  if (!initializedTenantIndexes.has(cacheKey)) {
    initializedTenantIndexes.add(cacheKey);
    void scopedModel.createIndexes().catch(() => {});
  }
  return scopedModel;
}
