import { Schema, model, Document } from 'mongoose';

export type ActivityLogLevel = 'INFO' | 'WARN' | 'ERROR';

export type ActivityLogStage =
  | 'API_DISPATCH'
  | 'META_API'
  | 'META_WEBHOOK'
  | 'BOT_RUNTIME'
  | 'APP_CALLBACK'
  | 'TEMPLATE_SYNC'
  | 'META_HEALTH'
  | 'PING_TEST'
  | 'BROADCAST';

export interface ActivityLogDocument extends Document {
  tenantId: string;
  requestId?: string;
  level: ActivityLogLevel;
  stage: ActivityLogStage;
  applicationId?: string;
  applicationName?: string;
  phone?: string;
  templateName?: string;
  wamid?: string;
  event: string;
  message: string;
  latencyMs?: number;
  httpStatus?: number;
  code?: string;
  metadata?: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

const TEN_DAYS_SECONDS = 10 * 24 * 60 * 60;

const activityLogSchema = new Schema<ActivityLogDocument>(
  {
    tenantId: { type: String, required: true, index: true },
    requestId: { type: String, index: true },
    level: {
      type: String,
      enum: ['INFO', 'WARN', 'ERROR'],
      default: 'INFO',
      index: true
    },
    stage: {
      type: String,
      enum: [
        'API_DISPATCH',
        'META_API',
        'META_WEBHOOK',
        'BOT_RUNTIME',
        'APP_CALLBACK',
        'TEMPLATE_SYNC',
        'META_HEALTH',
        'PING_TEST',
        'BROADCAST'
      ],
      required: true,
      index: true
    },
    applicationId: { type: String, index: true },
    applicationName: { type: String },
    phone: { type: String, index: true },
    templateName: { type: String, index: true },
    wamid: { type: String },
    event: { type: String, required: true },
    message: { type: String, required: true },
    latencyMs: { type: Number },
    httpStatus: { type: Number },
    code: { type: String },
    metadata: { type: Schema.Types.Mixed }
  },
  {
    timestamps: true,
    autoCreate: true,
    autoIndex: true
  }
);

activityLogSchema.index({ tenantId: 1, createdAt: -1 });
activityLogSchema.index({ requestId: 1, createdAt: 1 });
activityLogSchema.index({ createdAt: 1 }, { expireAfterSeconds: TEN_DAYS_SECONDS });

export const ActivityLogModel = model<ActivityLogDocument>('ActivityLog', activityLogSchema);
