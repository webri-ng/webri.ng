import Ajv, { Schema } from 'ajv';
import { NextFunction, Request, Response, RequestHandler } from 'express';
import { RequestValidationError } from '../app/error';
import { logger } from '../app';
import { loggingConfig } from '../config';

type RequestBody = Record<string, unknown>;

/**
 * Masks every field whose name contains 'password' (e.g. `newPassword`), so that
 * request bodies can be logged safely.
 * @param {RequestBody} [body] The request body. Express 5 leaves this undefined
 * when the request has no body.
 * @returns A copy of the body with sensitive fields masked.
 */
export function maskSensitiveFieldsInRequestBody(
	body: RequestBody | undefined
): RequestBody | undefined {
	if (!body) {
		return body;
	}

	return Object.fromEntries(
		Object.entries(body).map(([key, value]) => [
			key,
			/password/i.test(key) ? '******' : value
		])
	);
}

function logRequestBody(req: Request, res: Response): void {
	logger.debug('Incoming request', {
		path: req.path,
		method: req.method,
		body: maskSensitiveFieldsInRequestBody(req.body),
		...(res.locals.requestMetadata ?? {})
	});
}

/**
 * Sets up and returns the Express validation middleware.
 * Validates a request body against a specific request schema.
 * @param {Object} validationSchema The schema to validate the request against.
 * @returns The validation middleware.
 */
export function validateRequestBody(
	validationSchema: Readonly<Schema>
): RequestHandler {
	const ajv = new Ajv();

	return function validate(req: Request, res: Response, next: NextFunction) {
		if (req.body && loggingConfig.logIncomingRequests) {
			logRequestBody(req, res);
		}

		try {
			ajv.validate(validationSchema, req.body);
			if (ajv.errors) {
				return next(new RequestValidationError(ajv.errors[0].message));
			}

			return next(null);
		} catch (err) {
			logger.error('Error during request body validation', err);

			return next(err);
		}
	};
}
