import { RequestMetadata, Site, UUID, Webring } from '../../model';
import { EntityManager, IsNull } from 'typeorm';
import { getWebringByIdOrFail } from './getWebring';
import { logger } from '..';
import { appDataSource } from '../../infra/database';

/**
 * Soft-deletes a user.
 * Cascades to all the user's rings.
 * @async
 * @param {UUID} webringId - The id of the webring to delete.
 * @param {DeleteWebringOptions} [options] - Additional options for the process.
 * @returns The deleted webring.
 * @throws {ApiReturnableError} - If the supplied id is invalid.
 * @throws {ApiReturnableError} - If the specified webring cannot be found.
 */
export async function deleteWebring(
	webringId: UUID,
	options?: Partial<{
		/**
		 * The effective date for the deletion.
		 * Defaults to the current date if not specified.
		 */
		deletionDate: Date;

		/**
		 * The entity manager managing the transaction this will be run in.
		 * If this option is specified, then the operation will be run with this manager.
		 */
		transactionalEntityManager: EntityManager;
		requestMetadata: RequestMetadata;
	}>
): Promise<Webring> {
	// Use the caller's transaction if there is one, so this commits or rolls back
	// with it (as a savepoint). Otherwise, start a new transaction.
	const manager = options?.transactionalEntityManager ?? appDataSource.manager;

	return manager.transaction(async (transactionalEntityManager) => {
		const webring = await getWebringByIdOrFail(webringId, {
			transactionalEntityManager
		});

		const deletionDate: Date = options?.deletionDate ?? new Date();

		// Delete all of this webring's sites.
		await transactionalEntityManager.update(
			Site,
			{ parentWebringId: webringId, dateDeleted: IsNull() },
			{ dateDeleted: deletionDate, dateModified: new Date() }
		);

		webring.dateDeleted = deletionDate;
		webring.dateModified = new Date();

		logger.info('Deleting webring', {
			webringId: webring.ringId,
			webringUrl: webring.url,
			...(options?.requestMetadata ?? {})
		});

		return transactionalEntityManager.save(webring);
	});
}
