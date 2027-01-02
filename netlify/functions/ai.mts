import type { Config } from '@netlify/functions'
import { createAiHandler } from '../lib/ai-handler.ts'
import { authenticate } from '../lib/http.ts'
import { complete } from '../lib/model.ts'

export default createAiHandler(authenticate, complete)
export const config: Config = { path: '/api/ai/:kind', rateLimit: { windowLimit: 60, windowSize: 60, aggregateBy: ['ip', 'domain'] } }
