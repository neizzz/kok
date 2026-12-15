import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import { ZodError } from 'zod';
import {
  ConflictError,
  DomainError,
  ExternalEngineError,
  NotFoundError,
  UnauthorizedError,
  ValidationError,
} from '../../domain/errors.js';

export function mapDomainErrorToStatus(error: DomainError): number {
  if (error instanceof NotFoundError) return 404;
  if (error instanceof ConflictError) return 409;
  if (error instanceof ValidationError) return 400;
  if (error instanceof UnauthorizedError) return 401;
  if (error instanceof ExternalEngineError) return 502;
  return 500;
}

export function httpErrorHandler(
  error: FastifyError | Error,
  _request: FastifyRequest,
  reply: FastifyReply,
): void {
  if (error instanceof DomainError) {
    reply.status(mapDomainErrorToStatus(error)).send({ detail: error.message });
    return;
  }

  if (error instanceof ZodError) {
    const summary = error.issues
      .map((issue) => `${issue.path.join('.') || 'body'}: ${issue.message}`)
      .join('; ');
    reply.status(422).send({ detail: summary });
    return;
  }

  const statusCode =
    'statusCode' in error && typeof error.statusCode === 'number' ? error.statusCode : 500;
  reply.status(statusCode).send({ detail: error.message || 'Internal Server Error' });
}
