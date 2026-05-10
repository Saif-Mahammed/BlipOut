export function parsePagination(query = {}, { defaultLimit = 20, maxLimit = 50 } = {}) {
  const page = Math.max(Number.parseInt(query.page || "1", 10) || 1, 1);
  const limit = Math.min(
    Math.max(Number.parseInt(query.limit || String(defaultLimit), 10) || defaultLimit, 1),
    maxLimit,
  );
  const offset = (page - 1) * limit;

  return { page, limit, offset };
}

export function paginationEnvelope({ data, page, limit, total }) {
  return {
    data,
    pagination: {
      page,
      limit,
      total,
      hasMore: page * limit < total,
    },
  };
}

export function sanitizeSearchTerm(value) {
  return String(value || "").trim().slice(0, 100);
}
