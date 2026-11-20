import { UserModel } from '../modules/users/user.schema.js';
import { hashPassword } from '../core/security/password.js';

export async function seedUsers(): Promise<void> {
  const defaultPassword = await hashPassword('Admin@123');

  // Global Super Admin (Project Owner) - ONLY master seed user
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
    console.log(`[Seed] Created Super Admin: ${superAdmin.email} (Password: Admin@123)`);
  } else {
    // Ensure tenantId is system_root
    if (superAdmin.tenantId !== 'system_root') {
      superAdmin.tenantId = 'system_root';
      await superAdmin.save();
    }
    console.log(`[Seed] Super Admin exists: ${superAdmin.email} (tenantId: ${superAdmin.tenantId})`);
  }
}
