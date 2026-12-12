import { Request, Response } from 'express';
import { webringService } from '../../app';
import { GetNewSiteMethod, GetWebringSearchField } from '../../app/webring';

export const getNextSiteController = async (req: Request, res: Response) =>
	getNewSiteController(GetNewSiteMethod.Next, req, res);

export const getPreviousSiteController = async (req: Request, res: Response) =>
	getNewSiteController(GetNewSiteMethod.Previous, req, res);

export const getRandomSiteController = async (req: Request, res: Response) =>
	getNewSiteController(GetNewSiteMethod.Random, req, res);

/**
 * @note: Express automatically decodes URI components in the query parameters,
 * so we don't need to decode them ourselves.
 */
function getReferringUrlFromRequest(req: Request): string | undefined {
	const { via } = req.query;

	if (!via) {
		return undefined;
	}

	if (Array.isArray(via)) {
		return via[0].toString();
	}

	return via.toString();
}

function getIndexFromRequest(req: Request): number | undefined {
	const { index } = req.query;

	if (!index) {
		return undefined;
	}

	let currentIndex: number;
	if (Array.isArray(index)) {
		currentIndex = parseInt(index[0].toString());
	} else {
		currentIndex = parseInt(index.toString());
	}

	if (Number.isNaN(currentIndex)) {
		return undefined;
	}

	return currentIndex;
}

/**
 * Get next site controller.
 * @param {Request} req Express request body.
 * @param {Response} res Express Response.
 */
async function getNewSiteController(
	newSiteMethod: GetNewSiteMethod,
	req: Request,
	res: Response
): Promise<void> {
	const { webringUrl } = req.params;

	const currentIndex = getIndexFromRequest(req);
	const referringUrl = getReferringUrlFromRequest(req);

	const webring = await webringService.getWebring(
		GetWebringSearchField.Url,
		webringUrl
	);
	if (!webring) {
		return res.status(404).render('webring/notFound');
	}

	const newSite = await webringService.getNewSite(
		webring,
		newSiteMethod,
		currentIndex,
		referringUrl
	);
	// The new site can only be missing if the webring has no sites.
	if (!newSite) {
		return res.status(404).render('webring/noSites');
	}

	return res.redirect(303, newSite.url);
}
