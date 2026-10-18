const nodeEnv = process.env.NODE_ENV ?? 'development';
const isProd = nodeEnv === 'production';

// Обязательные переменные. Если чего-то нет — падаем сразу,
// чтобы не ловить undefined в рантайме (особенно на Render).
function required(name: string): string {
  const value = process.env[name];
  if (!value || !value.trim()) {
    throw new Error(
      `[config] Обязательная переменная окружения ${name} не задана. ` +
        `Локально — в .env, на Render — в Environment сервиса.`,
    );
  }
  return value;
}

export default () => ({
  nodeEnv,
  isProd,

  port: parseInt(process.env.PORT ?? '3500', 10),

  // CORS: список origin через запятую. Dev-дефолт — Vite.
  corsOrigin: process.env.CORS_ORIGIN ?? 'http://localhost:5173',

  // Базовый URL фронтенда (для ссылок в письмах, редиректов).
  appUrl: process.env.APP_URL ?? 'http://localhost:5173',

  database: {
    url: required('DATABASE_URL'),
  },

  redis: {
    host: process.env.REDIS_HOST ?? 'localhost',
    port: parseInt(process.env.REDIS_PORT ?? '6379', 10),
  },

  jwt: {
    accessSecret: required('JWT_ACCESS_SECRET'),
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN ?? '15m',
    refreshSecret: required('JWT_REFRESH_SECRET'),
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN ?? '7d',
  },

  cookie: {
    name: process.env.COOKIE_NAME ?? 'pmc_refresh',
    secure:
      (process.env.COOKIE_SECURE ?? (isProd ? 'true' : 'false')) === 'true',
    sameSite: (process.env.COOKIE_SAME_SITE ??
      (isProd ? 'none' : 'lax')) as 'lax' | 'strict' | 'none',
    domain: process.env.COOKIE_DOMAIN || undefined,
    path: process.env.COOKIE_PATH ?? '/api/auth',
  },

  smtp: {
    host: process.env.SMTP_HOST,
    port: parseInt(process.env.SMTP_PORT ?? '2525', 10),
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
    from: process.env.SMTP_FROM ?? 'no-reply@localhost',
  },

  ad: {
    mode: process.env.AD_MODE ?? 'mock',
    mockUsers: process.env.AD_MOCK_USERS ?? '',
    mockPassword: process.env.AD_MOCK_PASSWORD ?? 'test123',
    url: process.env.AD_URL,
    baseDn: process.env.AD_BASE_DN,
    bindDn: process.env.AD_BIND_DN,
    bindPassword: process.env.AD_BIND_PASSWORD,
    userSearchFilter: process.env.AD_USER_SEARCH_FILTER,
  },

  video: {
    webUrl: process.env.VIDEO_WEB_URL ?? 'http://localhost:5174',
    turnUrl: process.env.TURN_URL ?? '',
    turnSecret: process.env.TURN_SECRET ?? '',
    turnTtl: parseInt(process.env.TURN_TTL ?? '3600', 10),

    stunUrls: (process.env.STUN_URLS ?? 'stun:stun.l.google.com:19302')
      .split(',')
      .map((s) => s.trim()),
  },

  deepgram: {
    apiKey: process.env.DEEPGRAM_API_KEY ?? '',
    model: process.env.DEEPGRAM_MODEL ?? 'nova-3',
    language: process.env.DEEPGRAM_LANGUAGE ?? 'ru',
    diarize: process.env.DEEPGRAM_DIARIZE === 'true',
    utterances: process.env.DEEPGRAM_UTTERANCES !== 'false',
  },

});
