export default () => ({
  environment: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '5000', 10),
  apiPrefix: process.env.API_PREFIX || 'api',
  appUrl: process.env.APP_URL || 'http://localhost:5000',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:3000',
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:3000')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  database: {
    url: process.env.DATABASE_URL,
  },
  redis: {
    url: process.env.REDIS_URL || 'redis://127.0.0.1:6379',
    keyPrefix: process.env.REDIS_KEY_PREFIX || 'ims:',
  },
  auth: {
    accessTokenSecret: process.env.AUTH_ACCESS_TOKEN_SECRET,
    accessTokenTtl: process.env.AUTH_ACCESS_TOKEN_TTL || '15m',
    refreshTokenTtl: process.env.AUTH_REFRESH_TOKEN_TTL || '7d',
    issuer: process.env.AUTH_ISSUER || 'edunova-backend',
    audience: process.env.AUTH_AUDIENCE || 'edunova-frontend',
  },
  otp: {
    pepper: process.env.EMAIL_OTP_PEPPER,
    ttlSeconds: parseInt(process.env.EMAIL_OTP_TTL_SECONDS || '120', 10),
    resendCooldownSeconds: parseInt(process.env.EMAIL_OTP_RESEND_COOLDOWN_SECONDS || '60', 10),
    maxAttempts: parseInt(process.env.EMAIL_OTP_MAX_ATTEMPTS || '5', 10),
    length: parseInt(process.env.EMAIL_OTP_LENGTH || '6', 10),
  },
  email: {
    host: process.env.SMTP_HOST || '',
    port: parseInt(process.env.SMTP_PORT || '587', 10),
    secure: process.env.SMTP_SECURE === 'true',
    user: process.env.SMTP_USER || '',
    password: process.env.SMTP_PASSWORD || '',
    from: process.env.EMAIL_FROM || 'no-reply@edunova.ac.bd',
    fromName: process.env.EMAIL_FROM_NAME || 'Edunova Institute Management System',
  },
  throttle: {
    ttlSeconds: parseInt(process.env.THROTTLE_TTL_SECONDS || '60', 10),
    limit: parseInt(process.env.THROTTLE_LIMIT || '100', 10),
    authLimit: parseInt(process.env.AUTH_THROTTLE_LIMIT || '5', 10),
    otpLimit: parseInt(process.env.OTP_THROTTLE_LIMIT || '3', 10),
  },
  bootstrap: {
    enabled: process.env.ADMIN_BOOTSTRAP_ENABLED === 'true',
    email: process.env.ADMIN_BOOTSTRAP_EMAIL || '',
    password: process.env.ADMIN_BOOTSTRAP_PASSWORD || '',
  },
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME || '',
    apiKey: process.env.CLOUDINARY_API_KEY || '',
    apiSecret: process.env.CLOUDINARY_API_SECRET || '',
  },
});
