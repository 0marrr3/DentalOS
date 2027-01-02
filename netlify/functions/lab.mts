import type { Config } from '@netlify/functions'
import { authenticate } from '../lib/http.ts'
import { createLabHandler } from '../lib/lab-handler.ts'

export default createLabHandler(authenticate)
// The plates are shipped with the function (see netlify.toml), never published as files.
export const config: Config = { path: '/api/lab/*', method: 'GET', rateLimit: { windowLimit: 300, windowSize: 60, aggregateBy: ['ip', 'domain'] } }
