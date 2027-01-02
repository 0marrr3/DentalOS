import type { Config } from '@netlify/functions'
import { authenticate } from '../lib/http.ts'
import { createSourcesHandler } from '../lib/sources-handler.ts'

export default createSourcesHandler(authenticate)
export const config: Config = { path: '/api/sources', rateLimit: { windowLimit: 60, windowSize: 60, aggregateBy: ['ip', 'domain'] } }
