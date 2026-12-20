import * as Joi from 'joi';

export const envValidationSchema = Joi.object({
  NODE_ENV: Joi.string()
    .valid('development', 'production', 'test')
    .default('development'),
  PORT: Joi.number().port().default(3000),
  DB_HOST: Joi.string().default('localhost'),
  DB_PORT: Joi.number().default(5432),
  DB_USERNAME: Joi.string().required(),
  DB_PASSWORD: Joi.string().required(),
  DB_NAME: Joi.string().required(),
  JWT_SECRET: Joi.string().required(),
  JWT_REFRESH_SECRET: Joi.string().required(),
  JWT_ACCESS_EXPIRATION: Joi.string().default('15m'),
  JWT_REFRESH_EXPIRATION: Joi.string().default('7d'),
  CONFIRMATION_TOKEN_EXPIRATION_HOURS: Joi.number().default(1),
  PASSWORD_RESET_TOKEN_EXPIRATION_HOURS: Joi.number().default(1),
  APP_URL: Joi.string().uri().default('http://localhost:3000'),
  MAIL_HOST: Joi.string().default('mailpit'),
  MAIL_PORT: Joi.number().default(1025),
  MAIL_FROM: Joi.string().default('"StreamTube" <noreply@streamtube.com>'),
  SWAGGER_ENABLED: Joi.string().valid('true', 'false').default('false'),
  VIDEO_STORAGE_ENDPOINT: Joi.string().uri({ scheme: ['http', 'https'] }),
  VIDEO_STORAGE_PUBLIC_ENDPOINT: Joi.string().uri({ scheme: ['http', 'https'] }),
  VIDEO_STORAGE_REGION: Joi.string(),
  VIDEO_STORAGE_BUCKET: Joi.string().min(3).max(63),
  VIDEO_STORAGE_ACCESS_KEY: Joi.string().min(3),
  VIDEO_STORAGE_SECRET_KEY: Joi.string().min(8),
  VIDEO_REDIS_HOST: Joi.string(),
  VIDEO_REDIS_PORT: Joi.number().port(),
});
