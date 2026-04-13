import { Request } from 'express';
import { ApiLensConfig } from '../config/defaults';

export function extractAuthData(req: Request, config: ApiLensConfig): { userId: string | null; apiKey: string | null } {
  let userId = null;
  let apiKey = null;

  if (config.userResolver) {
    try {
      userId = config.userResolver(req);
    } catch (e) {
      console.error('[api-lens] Error in userResolver:', e);
    }
  }

  if (config.apiKeyResolver) {
    try {
      apiKey = config.apiKeyResolver(req);
    } catch (e) {
      console.error('[api-lens] Error in apiKeyResolver:', e);
    }
  }

  return { userId, apiKey };
}
