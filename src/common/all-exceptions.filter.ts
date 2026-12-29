import { ArgumentsHost, Catch, ExceptionFilter, Logger } from '@nestjs/common';
import { HttpException } from '@nestjs/common';
import { Prisma } from 'generated/prisma/client';
import { uniqueViolationMessage } from './prisma-errors';

interface ErrorBody {
  statusCode: number;
  error: string;
  message: string;
  code?: string;
  details?: unknown;
}

const STATUS_TEXT: Record<number, string> = {
  400: 'Bad Request',
  401: 'Unauthorized',
  403: 'Forbidden',
  404: 'Not Found',
  409: 'Conflict',
  422: 'Unprocessable Entity',
  500: 'Internal Server Error',
};

/**
 * Catches every error, from every controller, and responds in one shape:
 * { statusCode, error, message, code?, details? }. A client never needs to
 * know whether an error came from the guard, ValidationPipe, or Prisma.
 *
 * Never forwards a raw error message or stack trace for anything we didn't
 * expect - those are logged here, server-side, and the client gets a plain
 * generic message instead.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('ExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse();
    const body = this.toErrorBody(exception);
    response.status(body.statusCode).json(body);
  }

  private toErrorBody(exception: unknown): ErrorBody {
    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      return this.fromPrismaError(exception);
    }
    if (exception instanceof HttpException) {
      return this.fromHttpException(exception);
    }

    this.logger.error('Unhandled exception', exception instanceof Error ? exception.stack : exception);
    return { statusCode: 500, error: 'Internal Server Error', message: 'Something went wrong' };
  }

  private fromPrismaError(e: Prisma.PrismaClientKnownRequestError): ErrorBody {
    if (e.code === 'P2002') {
      const known = uniqueViolationMessage(e);
      return {
        statusCode: 409,
        error: 'Conflict',
        message: known?.message ?? 'That value is already in use',
        code: 'UNIQUE_VIOLATION',
        details: known ? { field: known.field } : undefined,
      };
    }
    if (e.code === 'P2025') {
      return { statusCode: 404, error: 'Not Found', message: 'Record not found' };
    }
    if (e.code === 'P2003') {
      return {
        statusCode: 409,
        error: 'Conflict',
        message: 'This record is still referenced and cannot be deleted',
        code: 'FOREIGN_KEY_VIOLATION',
      };
    }
    this.logger.error('Unhandled Prisma error', e);
    return { statusCode: 500, error: 'Internal Server Error', message: 'Something went wrong' };
  }

  private fromHttpException(e: HttpException): ErrorBody {
    const statusCode = e.getStatus();
    const body = e.getResponse();
    const defaultError = STATUS_TEXT[statusCode] ?? e.name;

    if (typeof body === 'string') {
      return { statusCode, error: defaultError, message: body };
    }

    const { message, error, code, statusCode: _sc, ...rest } = body as Record<string, unknown>;

    // ValidationPipe's failure shape carries `message` as a string[] (one
    // entry per failed field) - keep that list as `details`, not the message.
    if (Array.isArray(message)) {
      return { statusCode, error: (error as string) ?? defaultError, message: 'Validation failed', details: message };
    }

    // Anything beyond message/error/code on a thrown exception's body (e.g.
    // ConflictException({ code, message, companyId }) or
    // ({ code, message, products, children })) is deliberate - a controller
    // put it there for the client to act on. Keep it as `details`, don't
    // silently drop it.
    return {
      statusCode,
      error: (error as string) ?? defaultError,
      message: (message as string) ?? e.message,
      code: code as string | undefined,
      details: Object.keys(rest).length > 0 ? rest : undefined,
    };
  }
}
