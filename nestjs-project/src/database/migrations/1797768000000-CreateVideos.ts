import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateVideos1797768000000 implements MigrationInterface {
  name = 'CreateVideos1797768000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      "CREATE TYPE videos_status_enum AS ENUM ('draft', 'processing', 'ready', 'error')",
    );
    await queryRunner.query(`
      CREATE TABLE videos (
        id uuid PRIMARY KEY DEFAULT uuid_generate_v4(),
        channel_id uuid NOT NULL,
        title varchar(200) NOT NULL,
        content_type varchar(32) NOT NULL,
        size_bytes bigint NOT NULL,
        status videos_status_enum NOT NULL DEFAULT 'draft',
        object_key varchar(128) NOT NULL,
        thumbnail_key varchar(128),
        upload_id text,
        upload_expires_at timestamptz NOT NULL,
        duration_ms bigint,
        metadata jsonb,
        error_code varchar(32),
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "UQ_videos_object_key" UNIQUE (object_key),
        CONSTRAINT "CK_videos_size_bytes" CHECK (size_bytes BETWEEN 1 AND 10737418240),
        CONSTRAINT "FK_videos_channel" FOREIGN KEY (channel_id) REFERENCES channels(id)
      )
    `);
    await queryRunner.query(
      'CREATE INDEX "IDX_videos_channel" ON videos (channel_id)',
    );
    await queryRunner.query(
      'CREATE INDEX "IDX_videos_status_id" ON videos (status, id)',
    );
    await queryRunner.query(
      'CREATE INDEX "IDX_videos_draft_expiry" ON videos (upload_expires_at) WHERE status = \'draft\'',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE videos');
    await queryRunner.query('DROP TYPE videos_status_enum');
  }
}
