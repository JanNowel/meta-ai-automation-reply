import { z } from 'zod';

export const registerSchema = z.object({
  email: z.string().email().max(254),
  name: z.string().min(2).max(100),
  password: z.string().min(8).max(128)
});

export const loginSchema = z.object({
  email: z.string().email().max(254),
  password: z.string().min(1).max(128)
});

export const aiProviderSchema = z.enum(['nvidia', 'openai', 'gemini', 'deepseek', 'python']);

export const aiGenerateSchema = z.object({
  message: z.string().min(1).max(4000),
  conversationId: z.string().max(128).optional(),
  provider: aiProviderSchema.optional(),
  modelId: z.string().min(1).max(200).optional(),
  systemPrompt: z.string().max(4000).optional(),
  temperature: z.number().min(0).max(2).optional(),
  maxTokens: z.number().int().min(16).max(4096).optional()
});

export const aiTestSchema = z.object({
  provider: aiProviderSchema.optional(),
  modelId: z.string().min(1).max(200).optional(),
  prompt: z.string().min(1).max(500).optional()
});

export const aiSettingsSchema = z.object({
  primaryProvider: aiProviderSchema.optional(),
  primaryModelId: z.string().min(1).max(200).optional(),
  fallbackChain: z
    .array(
      z.object({
        provider: aiProviderSchema,
        modelId: z.string().min(1).max(200)
      })
    )
    .max(10)
    .optional(),
  temperature: z.number().min(0).max(2).optional(),
  maxTokens: z.number().int().min(32).max(4096).optional(),
  timeoutMs: z.number().int().min(1000).max(120000).optional(),
  maxRetries: z.number().int().min(0).max(5).optional(),
  contextWindowMessages: z.number().int().min(1).max(50).optional(),
  personality: z
    .object({
      assistantName: z.string().min(1).max(80).optional(),
      tone: z.enum(['friendly', 'professional', 'casual', 'concise']).optional(),
      customInstructions: z.string().max(2000).optional(),
      maxReplyCharacters: z.number().int().min(100).max(4000).optional(),
      replyInSameLanguage: z.boolean().optional()
    })
    .optional()
});

export const messagingConnectSchema = z.object({
  provider: z.enum(['personal-messenger', 'facebook-page', 'mock-dev', 'authorized-webhook']),
  webhookUrl: z.string().url().optional()
});

export const messagingTestSchema = z.object({
  recipientId: z.string().min(1).max(128).optional(),
  message: z.string().min(1).max(1000).optional()
});

export const mockIncomingSchema = z.object({
  eventId: z.string().min(1).max(128).optional(),
  senderId: z.string().min(1).max(128),
  senderName: z.string().min(1).max(120),
  content: z.string().min(1).max(4000),
  simulateDeliveryFailure: z.boolean().optional()
});

export const automationSettingsSchema = z.object({
  enabled: z.boolean().optional(),
  autoReplyDelayMs: z.number().int().min(0).max(30000).optional(),
  maxRepliesPerContactPerHour: z.number().int().min(1).max(200).optional(),
  duplicateWindowSeconds: z.number().int().min(10).max(86400).optional(),
  blockedContactIds: z.array(z.string().min(1).max(128)).max(500).optional(),
  allowedLanguages: z.array(z.enum(['en', 'tl', 'ceb', 'mixed'])).min(1).optional(),
  allowMockAutoSend: z.boolean().optional(),
  requireAuthorizedConnector: z.boolean().optional()
});

export const emergencyStopSchema = z.object({
  reason: z.string().min(1).max(500).optional()
});
