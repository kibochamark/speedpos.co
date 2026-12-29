import { randomUUID } from 'crypto';
import type { Params } from 'nestjs-pino';
import type { IncomingMessage } from 'http';

const isProd = process.env.NODE_ENV === 'production';

/**
 * One structured line per request (method/url/status/duration/reqId), plus
 * whatever PermissionsGuard adds via req.log.assign() once a token's been
 * verified (companyId/membershipId/role) - so every log line from a request
 * onward carries "who did this" without any service having to pass it in by
 * hand. Pretty-printed locally; raw JSON in production, for a log
 * aggregator to ingest.
 */
export const pinoHttpOptions: Params['pinoHttp'] = {
  level: process.env.LOG_LEVEL ?? (isProd ? 'info' : 'debug'),
  transport: isProd
    ? undefined
    : {
        target: 'pino-pretty',
        options: { colorize: true, singleLine: true, translateTime: 'HH:MM:ss', ignore: 'pid,hostname' },
      },

  genReqId: (req: IncomingMessage) => (req.headers['x-request-id'] as string | undefined) ?? randomUUID(),

  // Never let a request/response body or the bearer token itself reach a
  // log line, structured or not.
  redact: {
    paths: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'],
    censor: '[REDACTED]',
  },

  // 5xx or a thrown error -> error; a client mistake (4xx) -> warn (useful
  // to see spikes in these without them being noise at error level);
  // everything else -> info. Matches AllExceptionsFilter's own split.
  customLogLevel: (_req, res, err) => {
    if (res.statusCode >= 500 || err) return 'error';
    if (res.statusCode >= 400) return 'warn';
    return 'info';
  },

  customSuccessMessage: (req, res) => `${req.method} ${req.url} ${res.statusCode}`,
  customErrorMessage: (req, res, err) => `${req.method} ${req.url} ${res.statusCode} - ${err.message}`,
};
