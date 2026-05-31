import { searchPublicCatalog } from "../services/search-service.js";

export async function searchCatalog(req, res) {
  const data = await searchPublicCatalog({
    q: req.query.q,
    limit: req.query.limit,
  });
  res.json({ success: true, data });
}
