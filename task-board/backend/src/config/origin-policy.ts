const LOCAL_WEB_ORIGINS = [
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:5175',
];

function splitOrigins(value?: string) {
  return value
    ? value
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean)
    : [];
}

export function getAllowedOrigins(env: NodeJS.ProcessEnv = process.env) {
  return [
    ...LOCAL_WEB_ORIGINS,
    ...splitOrigins(env.CORS_ORIGIN),
    ...splitOrigins(env.FRONTEND_URL),
    ...splitOrigins(env.ADMIN_FRONTEND_URL),
  ];
}

export function isAllowedBrowserOrigin(origin: string | undefined) {
  return Boolean(origin && getAllowedOrigins().includes(origin));
}
