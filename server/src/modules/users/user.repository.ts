import { BaseTenantRepository } from '../../core/database/base-tenant.repository.js';
import { UserDocument, UserModel } from './user.schema.js';
import { IUserSession } from '../../core/types/user.types.js';

export class UserRepository extends BaseTenantRepository<UserDocument> {
  constructor() {
    super(UserModel);
  }

  public async findByEmailWithPassword(email: string, tenantId?: string): Promise<UserDocument | null> {
    const filter: Record<string, unknown> = {
      email: email.toLowerCase(),
      isDeleted: { $ne: true }
    };

    if (tenantId) {
      filter.tenantId = tenantId;
    }

    return this.model.findOne(filter).select('+password +sessions').exec();
  }

  public async findByIdWithSessions(id: string): Promise<UserDocument | null> {
    return this.model.findById(id).select('+sessions').exec();
  }

  public async findByRefreshTokenHash(refreshTokenHash: string): Promise<UserDocument | null> {
    return this.model
      .findOne({
        'sessions.refreshTokenHash': refreshTokenHash,
        isActive: true,
        isDeleted: { $ne: true }
      })
      .select('+sessions')
      .exec();
  }

  /**
   * Upserts a session for a given platform (1 Web + 1 Mobile maximum).
   * Replaces the old session of the same platform without affecting other platforms.
   */
  public async upsertSession(userId: string, sessionData: IUserSession): Promise<void> {
    // 1. Remove existing session for the same platform
    await this.model
      .findByIdAndUpdate(userId, {
        $pull: { sessions: { platform: sessionData.platform } }
      })
      .exec();

    // 2. Push the newly created session
    await this.model
      .findByIdAndUpdate(userId, {
        $push: { sessions: sessionData }
      })
      .exec();
  }

  /**
   * Updates lastActiveAt and rotates refreshTokenHash on silent refresh
   */
  public async touchSession(userId: string, oldTokenHash: string, newRefreshTokenHash?: string): Promise<void> {
    const update: Record<string, unknown> = {
      'sessions.$.lastActiveAt': new Date()
    };

    if (newRefreshTokenHash) {
      update['sessions.$.refreshTokenHash'] = newRefreshTokenHash;
    }

    await this.model
      .updateOne(
        { _id: userId, 'sessions.refreshTokenHash': oldTokenHash },
        { $set: update }
      )
      .exec();
  }

  /**
   * Removes a single session on logout by matching the refreshTokenHash
   */
  public async removeSession(userId: string, refreshTokenHash: string): Promise<void> {
    await this.model
      .updateOne(
        { _id: userId },
        { $pull: { sessions: { refreshTokenHash } } }
      )
      .exec();
  }

  /**
   * Clears all sessions (e.g. on password change or admin revoke)
   */
  public async clearAllSessions(userId: string): Promise<void> {
    await this.model.updateOne({ _id: userId }, { $set: { sessions: [] } }).exec();
  }

  /**
   * Retrieves active mobile FCM tokens for push notification delivery
   */
  public async getActiveFcmTokens(userId: string): Promise<string[]> {
    const user = await this.model.findById(userId).select('+sessions').exec();
    if (!user || !user.sessions) return [];
    return user.sessions
      .filter((s) => s.platform === 'mobile' && Boolean(s.fcmToken))
      .map((s) => s.fcmToken as string);
  }

  public async findGlobalByEmail(email: string): Promise<UserDocument[]> {
    return this.model.find({ email: email.toLowerCase(), isDeleted: { $ne: true } }).select('+password').exec();
  }
}
