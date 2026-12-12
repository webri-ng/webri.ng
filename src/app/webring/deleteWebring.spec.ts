import * as dayjs from 'dayjs';
import { before, describe, it } from 'mocha';
import { stub } from 'sinon';
import { expect } from 'chai';
import * as chai from 'chai';
import * as chaiAsPromised from 'chai-as-promised';
chai.use(chaiAsPromised);

import { Site, User, Webring } from '../../model';
import { deleteWebring } from '.';
import { logger, testUtils, userService } from '..';
import { appDataSource } from '../../infra/database';
import { ApiReturnableError } from '../error';
import {
	invalidWebringIdErrorMessage,
	webringNotFoundError
} from '../../api/api-error-response';

describe('Webring soft-deletion', function () {
	this.timeout(testUtils.defaultTestTimeout);

	let testUser: User;
	let testWebring: Webring;
	let testWebring2: Webring;
	let testWebring3: Webring;
	let testWebring4: Webring;

	let testSite: Site | null;
	let testSite2: Site | null;
	let testSite3: Site;
	let testSite4: Site;

	before(async function beforeTesting() {
		testUser = await testUtils.insertTestUser();
		testWebring = await testUtils.insertTestWebring(testUser.userId!);
		testWebring2 = await testUtils.insertTestWebring(testUser.userId!);
		testWebring3 = await testUtils.insertTestWebring(testUser.userId!);
		testWebring4 = await testUtils.insertTestWebring(testUser.userId!);

		testSite = await testUtils.insertTestSite(
			testWebring.ringId!,
			testUser.userId!
		);
		testSite2 = await testUtils.insertTestSite(
			testWebring.ringId!,
			testUser.userId!
		);
		testSite3 = await testUtils.insertTestSite(
			testWebring2.ringId!,
			testUser.userId!
		);
		testSite4 = await testUtils.insertTestSite(
			testWebring4.ringId!,
			testUser.userId!
		);
	});

	after(async function afterTesting() {
		testUser = await userService.deleteUser(testUser.userId!);
	});

	it('should throw an exception when passed an empty ringId', async function () {
		return expect(deleteWebring('')).to.be.rejectedWith(
			ApiReturnableError,
			invalidWebringIdErrorMessage
		);
	});

	it('should throw an exception when passed an invalid ringId', async function () {
		return expect(deleteWebring(testUtils.invalidUuid)).to.be.rejectedWith(
			ApiReturnableError,
			invalidWebringIdErrorMessage
		);
	});

	it('should throw an exception when passed a nonexistent ringId', async function () {
		return expect(deleteWebring(testUtils.dummyUuid)).to.be.rejectedWith(
			ApiReturnableError,
			webringNotFoundError.message
		);
	});

	describe('should correctly delete a webring', function () {
		it('should correctly delete the webring entity', async function () {
			const deletedWebring = await deleteWebring(testWebring.ringId!);

			expect(deletedWebring.dateDeleted).to.not.be.null;
			expect(dayjs(deletedWebring.dateDeleted).isSame(dayjs(), 'minute')).to.be
				.true;
		});

		it("should correctly delete a webring's sites", async function () {
			testSite = await appDataSource.getRepository(Site).findOneBy({
				siteId: testSite?.siteId
			});
			expect(testSite?.dateDeleted).to.not.be.null;
			expect(dayjs(testSite?.dateDeleted).isSame(dayjs(), 'minute')).to.be.true;

			testSite2 = await appDataSource.getRepository(Site).findOneBy({
				siteId: testSite2?.siteId
			});
			expect(testSite2?.dateDeleted).to.not.be.null;
			expect(dayjs(testSite2?.dateDeleted).isSame(dayjs(), 'minute')).to.be
				.true;
		});
	});

	it('should correctly delete a webring and its sites at an arbitrary date', async function () {
		const deletionDate = dayjs().subtract(1, 'day').toDate();
		const deletedWebring = await deleteWebring(testWebring2.ringId!, {
			deletionDate
		});

		expect(deletedWebring.dateDeleted).to.not.be.null;
		expect(dayjs(deletedWebring.dateDeleted).isSame(deletionDate)).to.be.true;

		const deletedSite = await appDataSource.getRepository(Site).findOneBy({
			siteId: testSite3.siteId
		});
		expect(dayjs(deletedSite?.dateDeleted).isSame(deletionDate)).to.be.true;
	});

	it('should not delete any sites if the deletion fails partway', async function () {
		// Throws after the sites are updated, but before the webring is saved.
		const loggerStub = stub(logger, 'info').throws(new Error('Connection lost'));

		try {
			await expect(deleteWebring(testWebring4.ringId!)).to.be.rejectedWith(
				'Connection lost'
			);
		} finally {
			loggerStub.restore();
		}

		const site = await appDataSource.getRepository(Site).findOneBy({
			siteId: testSite4.siteId
		});
		expect(site?.dateDeleted).to.be.null;
	});

	it('should correctly delete a webring within a transaction', async function () {
		await appDataSource.transaction(async (transactionalEntityManager) => {
			const deletionDate = new Date();
			const deletedWebring = await deleteWebring(testWebring3.ringId!, {
				deletionDate,
				transactionalEntityManager
			});

			expect(deletedWebring.dateDeleted).to.not.be.null;
			expect(dayjs(deletedWebring.dateDeleted).isSame(deletionDate)).to.be.true;
		});
	});
});
