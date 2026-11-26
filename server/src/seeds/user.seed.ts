import { UserModel } from '../modules/users/user.schema.js';
import { UserDirectoryModel } from '../modules/users/user-directory.schema.js';
import { hashPassword } from '../core/security/password.js';

export async function seedUsers(): Promise<void> {
  const defaultPassword = await hashPassword('Admin@123');

  // Seed ONLY Global Platform Super Admin in Master DB (tenantId: system_root)
  const superAdminEmail = 'superadmin@triune.com';
  let superAdmin = await UserModel.findOne({ email: superAdminEmail });
  if (!superAdmin) {
    superAdmin = await UserModel.create({
      tenantId: 'system_root',
      email: superAdminEmail,
      password: defaultPassword,
      firstName: 'System',
      lastName: 'SuperAdmin',
      role: 'SUPER_ADMIN',
      isActive: true
    });
    console.log(`[Seed] Created Platform Super Admin: ${superAdmin.email} (Password: Admin@123)`);
  } else {
    if (superAdmin.tenantId !== 'system_root') {
      superAdmin.tenantId = 'system_root';
      await superAdmin.save();
    }
    console.log(`[Seed] Platform Super Admin exists: ${superAdmin.email} (tenantId: ${superAdmin.tenantId})`);
  }

  // Ensure Master UserDirectory entry exists for Super Admin
  await UserDirectoryModel.findOneAndUpdate(
    { email: superAdmin.email },
    {
      email: superAdmin.email,
      userId: superAdmin._id.toString(),
      tenantId: 'system_root',
      tenantSlug: 'system_root',
      dbName: undefined,
      role: 'SUPER_ADMIN',
      isActive: superAdmin.isActive
    },
    { upsert: true, new: true }
  );
}
