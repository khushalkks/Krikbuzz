import dotenv from 'dotenv';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { USER_ROLES } from '../constants/appConstants.js';
import { User } from '../models/User.js';

dotenv.config();

/**
 * Controlled server-side script to provision the first ADMIN user.
 * Requires MONGODB_URI, ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD in environment.
 */
async function seedFirstAdmin() {
  const mongodbUri = (process.env.MONGODB_URI || '').trim();
  const name = (process.env.ADMIN_NAME || '').trim();
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';

  if (!mongodbUri || !name || !email || password.length < 8) {
    console.error(
      'Missing required environment variables: MONGODB_URI, ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD (8+ chars).'
    );
    process.exit(1);
  }

  const dbResult = await connectDatabase(mongodbUri);
  if (!dbResult.connected) {
    console.error('Could not connect to MongoDB Atlas:', dbResult.error);
    process.exit(1);
  }

  try {
    const existingAdmin = await User.findOne({ role: USER_ROLES.ADMIN });
    if (existingAdmin) {
      console.info(
        `An ADMIN account already exists (${existingAdmin.email}). Skipping creation.`
      );
      return;
    }

    const existingEmail = await User.findOne({ email });
    if (existingEmail) {
      console.error(`User with email ${email} already exists as ${existingEmail.role}.`);
      process.exitCode = 1;
      return;
    }

    const adminUser = await User.create({
      name,
      username: 'krikbuzz_admin',
      email,
      password,
      role: USER_ROLES.ADMIN,
    });

    console.info(`Provisioned initial ADMIN account: ${adminUser.email}`);
  } finally {
    await disconnectDatabase();
  }
}

seedFirstAdmin().catch((err) => {
  console.error('Failed to seed admin account:', err.message);
  process.exit(1);
});
