/**
 * Error handling middleware for express routes.
 * This module is included in server/index.js as a middleware function
 * to catch all non-specific errors not caught by the individual api routers.
 * @module api/errorHandler
 * @type {Function}
 */

import { NextFunction, Request, Response } from 'express';
import { logger, createErrorReference } from '../app';
import {
	loginExpiredError,
	requestAuthenticationFailedError,
	requestValidationError,
	unhandledExceptionError
} from './api-error-response';
import { loggingConfig } from '../config';
import {
	ApiReturnableError,
	AuthenticationFailedError,
	RequestValidationError,
	SessionExpiredError
} from '../app/error';
import { maskSensitiveFieldsInRequestBody } from './validateRequestBody';

/**
 * Request error handling middleware.
 * All unhandled errors in API-driven services are caught here.
 * Any request validation errors that are unhandled are caught here.
 * Application should not have any unhandled errors that do not terminate here.
 * Any unhandled application errors will send a 500 response.
 * @param {Request} req Express request body.
 * @param {Response} res Express Response.
 * @param {NextFunction} next Express next middleware handler.
 */
export default function requestErrorHander(
	err: Error,
	req: Request,
	res: Response,
	_next: NextFunction
): Response {
	// Handle request validation errors.
	if (err instanceof RequestValidationError) {
		if (loggingConfig.logRequestValidation) {
			// If we want to log request validation debug information.
			logger.debug(`Request validation error: ${err.message}`, {
				path: req.path,
				body: maskSensitiveFieldsInRequestBody(req.body),
				...(res.locals.requestMetadata ?? {})
			});
		}

		// No need to reveal API specs to frontend in case of error.
		return res.status(requestValidationError.httpStatus).json({
			code: requestValidationError.code,
			error: requestValidationError.message,
			retryable: false
		});
	}

	// Handle authentication errors.
	if (err instanceof AuthenticationFailedError) {
		return res.status(requestAuthenticationFailedError.httpStatus).json({
			code: requestAuthenticationFailedError.code,
			error: requestAuthenticationFailedError.message,
			retryable: false
		});
	}

	if (err instanceof SessionExpiredError) {
		return res.status(loginExpiredError.httpStatus).json({
			code: loginExpiredError.code,
			error: loginExpiredError.message,
			retryable: false
		});
	}

	// If this is any other instance of an API returnable error.
	if (err instanceof ApiReturnableError) {
		return res.status(err.httpStatus).json({
			code: err.code,
			error: err.message,
			retryable: false
		});
	}

	// All other unhandled errors.

	/**
	 * The error 'reference' code to return to the frontend.
	 * This provides a code which can be referenced when talking with support. This makes
	 * finding an error in the logs easier.
	 */
	const errorReference: string = createErrorReference();

	// Log stack trace.
	console.error(err);

	logger.error(`Unhandled error '${errorReference}'`, {
		body: maskSensitiveFieldsInRequestBody(req.body),
		err,
		errorReference,
		...(res.locals.requestMetadata ?? {})
	});

	return res.status(unhandledExceptionError.httpStatus).json({
		code: unhandledExceptionError.code,
		error:
			'An unhandled server error has occurred. ' +
			'If this error persists, please contact support and quote error ' +
			`reference '${errorReference}'`,
		reference: errorReference
	});
}
