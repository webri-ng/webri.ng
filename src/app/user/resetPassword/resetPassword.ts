import { getUser, GetUserSearchField } from '..';
import { logger } from '../..';
import { userNotFoundError } from '../../../api/api-error-response';
import { appDataSource } from '../../../infra/database';
import { RequestMetadata, User } from '../../../model';
import { ApiReturnableError } from '../../error';
import { hashPassword } from '../password';
import { sendResetPasswordEmail } from './sendResetPasswordEmail';

/**
 * Resets a particular user's password, and emails the temporary password to the user.
 * @param {UUID} email The email of the user whose password to reset.
 * @param options Additional options.
 * @throws {ApiReturnableError} If the email provided does not correspond to a real user.
 */
export async function resetPassword(
	email: string,
	options?: Partial<{
		requestMetadata: RequestMetadata;
	}>
): Promise<User> {
	const user: User | null = await getUser(
		GetUserSearchField.Email,
		User.normaliseEmailAddress(email)
	);
	if (!user) {
		logger.debug('Received password reset request for nonexistent user', {
			email,
			...(options?.requestMetadata ?? {})
		});

		throw ApiReturnableError.fromApiErrorResponseDetails(userNotFoundError);
	}

	const temporaryPassword = User.generateRandomPassword();

	// Hash the temporary password, and store in the user entity.
	user.passwordHash = await hashPassword(temporaryPassword);
	user.dateModified = new Date();
	user.passwordSetTime = new Date();
	user.passwordExpiryTime = User.getTempPasswordExpiryDate();
	user.lockedDueToFailedAuth = false;
	user.incorrectPasswordAttemptCount = 0;

	logger.info('Reset user password', {
		userId: user.userId,
		email: user.email,
		...(options?.requestMetadata ?? {})
	});

	await sendResetPasswordEmail(user, temporaryPassword);

	return appDataSource.getRepository(User).save(user);
}
