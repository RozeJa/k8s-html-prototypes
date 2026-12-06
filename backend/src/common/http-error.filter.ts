import { type ArgumentsHost, Catch, HttpException } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';

/**
 * Error bodies as docs/api.md has them: `{ message }` (or `{ errors, total }`) without Nest's
 * `statusCode` and `error`. Errors Nest maps from Express and body-parser carry the original as
 * `cause` and an English text, they get a Czech one.
 */
@Catch(HttpException)
export class HttpErrorFilter extends BaseExceptionFilter {
  catch(exception: HttpException, host: ArgumentsHost): void {
    super.catch(new HttpException(publicBody(exception), exception.getStatus()), host);
  }
}

function publicBody(exception: HttpException): object {
  if (exception.cause instanceof SyntaxError)
    return { message: 'Tělo požadavku není platný JSON.' };
  if (exception.cause instanceof Error) return { message: 'Požadavek nelze zpracovat.' };
  const body = exception.getResponse();
  if (typeof body === 'string') return { message: body };
  const { statusCode: _status, error: _error, ...rest } = body as Record<string, unknown>;
  return rest;
}
