import {
  confirmPartnerSafetyCheckin,
  getCommunityDonationSummary,
  getLocalityBlipScore,
  getNeighborhoodActivity,
  listActiveGroupBuys,
  listActiveStoreEvents,
} from "../services/local-feature-service.js";

export async function getNeighborhoodActivityFeed(req, res) {
  const data = await getNeighborhoodActivity({ locality: req.query.locality });
  res.json({ success: true, data });
}

export async function getBlipScore(req, res) {
  const data = await getLocalityBlipScore({ locality: req.query.locality });
  res.json({ success: true, data });
}

export async function getStoreEvents(req, res) {
  const data = await listActiveStoreEvents({ locality: req.query.locality });
  res.json({ success: true, data });
}

export async function getGroupBuys(req, res) {
  const data = await listActiveGroupBuys();
  res.json({ success: true, data });
}

export async function getDonationSummary(req, res) {
  const data = await getCommunityDonationSummary();
  res.json({ success: true, data });
}

export async function postSafetyCheckinConfirmation(req, res) {
  const data = await confirmPartnerSafetyCheckin({
    userId: req.auth.profile.id,
    checkinId: req.params.checkinId,
  });
  res.json({ success: true, data });
}
