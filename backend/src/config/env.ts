import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config();

export interface AppConfig {
  nodeEnv: 'development' | 'production' | 'test';
  port: number;
  frontendUrl: string;
  jwtSecret: string;
  jwtExpiresIn: string;
  adminEmail: string;
  adminPassword: string;
  firebase: {
    projectId: string;
    clientEmail: string;
    privateKey: string;
    serviceAccountPath: string;
    databaseUrl: string;
    emulatorHost: string;
    testMode: string;
  };
  nvidia: {
    only: boolean;
    apiKey: string;
    baseUrl: string;
    defaultModelId: string;
  };
  openai: {
    apiKey: string;
    baseUrl: string;
    defaultModelId: string;
  };
  gemini: {
    apiKey: string;
    defaultModelId: string;
  };
  deepseek: {
    apiKey: string;
    baseUrl: string;
    defaultModelId: string;
  };
  pythonAi: {
    url: string;
    apiKey: string;
  };
  messaging: {
    provider: string;
    apiKey: string;
    webhookSecret: string;
    allowMockAutoSend: boolean;
  };
  facebookPage: {
    pageId: string;
    pageAccessToken: string;
    appSecret: string;
    verifyToken: string;
    graphApiVersion: string;
  };
}

export function loadConfig(): AppConfig {
  const nodeEnvRaw = process.env.NODE_ENV ?? 'development';
  const nodeEnv: AppConfig['nodeEnv'] =
    nodeEnvRaw === 'production' || nodeEnvRaw === 'test' ? nodeEnvRaw : 'development';

  return {
    nodeEnv,
    port: Number(process.env.PORT ?? 5000),
    frontendUrl:
      process.env.FRONTEND_URL || process.env.RENDER_EXTERNAL_URL || 'http://localhost:5173',
    jwtSecret: process.env.JWT_SECRET ?? (nodeEnv === 'test' ? 'test-jwt-secret-key-32-chars-minimum' : ''),
    jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '12h',
    adminEmail: process.env.ADMIN_EMAIL ?? '',
    adminPassword: process.env.ADMIN_PASSWORD ?? '',
    firebase: {
      projectId: process.env.FIREBASE_PROJECT_ID ?? '',
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL ?? '',
      privateKey: (process.env.FIREBASE_PRIVATE_KEY ?? '').replace(/\\n/g, '\n'),
      serviceAccountPath: process.env.FIREBASE_SERVICE_ACCOUNT_PATH ?? '',
      databaseUrl: process.env.FIREBASE_DATABASE_URL ?? '',
      emulatorHost: process.env.FIRESTORE_EMULATOR_HOST ?? '',
      testMode: process.env.FIREBASE_TEST_MODE ?? ''
    },
    nvidia: {
      only: process.env.NVIDIA_ONLY !== 'false',
      apiKey: process.env.NVIDIA_API_KEY ?? '',
      baseUrl: process.env.NVIDIA_BASE_URL ?? 'https://integrate.api.nvidia.com/v1',
      defaultModelId: process.env.NVIDIA_MODEL_ID ?? 'nvidia/nemotron-3.5-super-vl-120b-a12b'
    },
    openai: {
      apiKey: process.env.OPENAI_API_KEY ?? '',
      baseUrl: process.env.OPENAI_BASE_URL ?? 'https://api.openai.com/v1',
      defaultModelId: process.env.OPENAI_MODEL_ID ?? 'gpt-4o-mini'
    },
    gemini: {
      apiKey: process.env.GEMINI_API_KEY ?? '',
      defaultModelId: process.env.GEMINI_MODEL_ID ?? 'gemini-2.0-flash'
    },
    deepseek: {
      apiKey: process.env.DEEPSEEK_API_KEY ?? '',
      baseUrl: process.env.DEEPSEEK_BASE_URL ?? 'https://api.deepseek.com/v1',
      defaultModelId: process.env.DEEPSEEK_MODEL_ID ?? 'deepseek-chat'
    },
    pythonAi: {
      url: process.env.PYTHON_AI_URL ?? 'http://localhost:8000',
      apiKey: process.env.PYTHON_AI_API_KEY ?? ''
    },
    messaging: {
      provider: process.env.MESSAGING_PROVIDER ?? 'personal-messenger',
      apiKey: process.env.MESSAGING_API_KEY ?? '',
      webhookSecret: process.env.MESSAGING_WEBHOOK_SECRET ?? '',
      allowMockAutoSend: process.env.MESSAGING_ALLOW_MOCK_AUTOSEND === 'true'
    },
    facebookPage: {
      pageId: process.env.META_PAGE_ID ?? '',
      pageAccessToken: process.env.META_PAGE_ACCESS_TOKEN ?? '',
      appSecret: process.env.META_APP_SECRET ?? '',
      verifyToken: process.env.META_VERIFY_TOKEN ?? '',
      graphApiVersion: process.env.META_GRAPH_API_VERSION ?? 'v22.0'
    }
  };
}

export const config = loadConfig();
