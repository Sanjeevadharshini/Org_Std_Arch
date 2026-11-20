import { connectDatabase, disconnectDatabase } from '../core/database/connection.js';
import { env } from '../config/env.js';
import { seedUsers } from './user.seed.js';

async function runMasterSeed() {
  console.log('==============================================');
  console.log('🌱 Starting Triune Master Database Seeding...');
  console.log(`Connecting to: ${env.MONGO_URI}`);
  console.log('==============================================');

  try {
    await connectDatabase({ uri: env.MONGO_URI });

    // Seed ONLY Global Super Admin (Project Owner)
    await seedUsers();

    console.log('==============================================');
    console.log('✅ Master Database Seeding Completed Successfully!');
    console.log('Default credentials for testing:');
    console.log('  🛡️ Super Admin: superadmin@triune.com / Admin@123');
    console.log('==============================================');
  } catch (error) {
    console.error('❌ Master Seeding failed:', error);
    process.exit(1);
  } finally {
    await disconnectDatabase();
    process.exit(0);
  }
}

runMasterSeed();
