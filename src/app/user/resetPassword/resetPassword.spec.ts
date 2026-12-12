import * as dayjs from 'dayjs';
import { before, after, describe, it } from 'mocha';
import { expect } from 'chai';
import * as chai from 'chai';
import * as chaiAsPromised from 'chai-as-promised';
import { stub } from 'sinon';
import { User } from '../../../model';
import { validatePassword } from '../password';
import { userService, testUtils } from '../..';
import { ApiReturnableError } from '../../error';
import { resetPassword } from '.';
import { appDataSource } from '../../../infra/database';
import {
	invalidEmailAddressError,
	userNotFoundError
} from '../../../api/api-error-response';

chai.use(chaiAsPromised);

describe('Reset user password', function () {
	this.timeout(testUtils.defaultTestTimeout);

	let testUser: User;

	before(async function beforeTesting() {
		testUser = await testUtils.insertTestUser();
	});

	after(async function tearDown() {
		await userService.deleteUser(testUser.userId!);
	});

	it('should throw an exception when passed no email', async function () {
		return expect(resetPassword(''))
			.to.eventually.be.rejectedWith(ApiReturnableError)
			.and.have.property('code', invalidEmailAddressError.code);
	});

	it('should find the user when the email has capitals and spaces', async function () {
		const resetUser = await resetPassword(` ${testUser.email.toUpperCase()} `);

		expect(resetUser.userId).to.equal(testUser.userId);
	});

	it('should throw an exception when passed a nonexistent userId', async function () {
		return expect(resetPassword(testUtils.dummyUuid))
			.to.eventually.be.rejectedWith(ApiReturnableError)
			.and.have.property('code', userNotFoundError.code);
	});

	it("should correctly reset a customer's password", async function () {
		testUser = await resetPassword(testUser.email);

		expect(testUser).to.not.be.null;
		expect(dayjs(testUser.dateModified).isSame(new Date(), 'hour')).to.be.true;
		expect(dayjs(testUser.passwordSetTime).isSame(new Date(), 'hour')).to.be
			.true;
		expect(
			dayjs(testUser.passwordExpiryTime).isSame(
				User.getTempPasswordExpiryDate(),
				'hour'
			)
		).to.be.true;
		expect(testUser.lockedDueToFailedAuth).to.be.false;
		expect(testUser.incorrectPasswordAttemptCount).to.equal(0);
	});

	it('should set the password to a securely generated temporary password', async function () {
		const temporaryPassword = User.generateRandomPassword();
		const generatorStub = stub(User, 'generateRandomPassword').returns(
			temporaryPassword
		);

		try {
			testUser = await resetPassword(testUser.email);
		} finally {
			generatorStub.restore();
		}

		expect(await validatePassword(temporaryPassword, testUser.passwordHash)).to
			.be.true;
	});

	it('should correctly unlock a locked user account', async function () {
		testUser.lockedDueToFailedAuth = true;
		await appDataSource.getRepository(User).save(testUser);

		testUser = await resetPassword(testUser.email);

		expect(testUser).to.not.be.null;
		expect(testUser.lockedDueToFailedAuth).to.be.false;
		expect(testUser.incorrectPasswordAttemptCount).to.equal(0);
	});
});
