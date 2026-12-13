/**
 * Clamped pagination parser (Constitution Article IV)
 * Guarantees page >= 1 and 1 <= limit <= 100
 */
function parsePagination(query = {}, defaultLimit = 50, maxLimit = 100) {
  const rawPage = parseInt(query.page || query.pageNumber, 10);
  const rawLimit = parseInt(query.limit || query.pageSize, 10);

  const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;
  const limit =
    Number.isFinite(rawLimit) && rawLimit >= 1
      ? Math.min(rawLimit, maxLimit)
      : Math.min(defaultLimit, maxLimit);

  const skip = (page - 1) * limit;
  return { page, limit, skip };
}

function buildPaginationResult(total, page, limit) {
  const numberOfPages = Math.max(1, Math.ceil(total / limit));
  const result = {
    currentPage: page,
    limit,
    numberOfPages,
    totalCount: total,
    totalResults: total,
    totalPages: numberOfPages,
  };
  if (page * limit < total) result.next = page + 1;
  if (page > 1) result.prev = page - 1;
  return result;
}

module.exports = { parsePagination, buildPaginationResult };
