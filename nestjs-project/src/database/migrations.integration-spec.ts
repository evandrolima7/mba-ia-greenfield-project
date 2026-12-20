import { randomUUID } from 'node:crypto';
import type { DataSource } from 'typeorm';
import { User } from '../users/entities/user.entity';
import { Channel } from '../channels/entities/channel.entity';
import { RefreshToken } from '../auth/entities/refresh-token.entity';
import { VerificationToken } from '../auth/entities/verification-token.entity';
import { CreateUsersAndChannels1775687773260 } from './migrations/1775687773260-CreateUsersAndChannels';
import { CreateAuthTokens1777579850478 } from './migrations/1777579850478-CreateAuthTokens';
import { CreateVideos1797768000000 } from './migrations/1797768000000-CreateVideos';
import { createTestDataSource } from '../test/create-test-data-source';

const MANAGED_TABLES = [
  'videos',
  'refresh_tokens',
  'verification_tokens',
  'channels',
  'users',
];

describe('Database migrations (integration)', () => {
  const database = `streamtube_migrations_${randomUUID().replace(/-/g, '')}`;
  let admin: DataSource;
  let dataSource: DataSource;
  let databaseCreated = false;

  beforeAll(async () => {
    admin = createTestDataSource([], { synchronize: false });
    await admin.initialize();
    await admin.query(`CREATE DATABASE "${database}"`);
    databaseCreated = true;
    dataSource = createTestDataSource(
      [User, Channel, RefreshToken, VerificationToken],
      {
        database,
        synchronize: false,
        migrations: [
          CreateUsersAndChannels1775687773260,
          CreateAuthTokens1777579850478,
          CreateVideos1797768000000,
        ],
      },
    );

    await dataSource.initialize();
  });

  afterAll(async () => {
    if (!admin?.isInitialized) return;
    try {
      if (dataSource?.isInitialized) await dataSource.destroy();
      if (databaseCreated) await admin.query(`DROP DATABASE "${database}"`);
    } finally {
      await admin.destroy();
    }
  });

  it('should apply all migrations and create the five tables', async () => {
    const ranMigrations = await dataSource.runMigrations();

    expect(ranMigrations).toHaveLength(3);

    const result = await dataSource.query<{ table_name: string }[]>(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'public'
         AND table_name = ANY($1::text[])
       ORDER BY table_name`,
      [MANAGED_TABLES],
    );
    const tableNames = result.map((r) => r.table_name);
    expect(tableNames).toEqual([
      'channels',
      'refresh_tokens',
      'users',
      'verification_tokens',
      'videos',
    ]);
  });

  it('should revert the last migration and remove videos', async () => {
    await dataSource.undoLastMigration();

    const result = await dataSource.query<{ table_name: string }[]>(
      `SELECT table_name FROM information_schema.tables
       WHERE table_schema = 'public'
         AND table_name = ANY($1::text[])`,
      [['videos']],
    );
    expect(result).toHaveLength(0);
  });
});
