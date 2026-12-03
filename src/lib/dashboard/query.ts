export type Query = Record<string, string | string[] | undefined>;
export type QueryProps = { searchParams: Promise<Query> };

export function first(value: Query[string]): string {
  return (Array.isArray(value) ? value[0] : value) ?? "";
}

export function searchText(query: Query): string {
  return first(query.q).trim().slice(0, 80);
}

export function pageNumber(query: Query): number {
  const page = Number(first(query.page));
  return Number.isSafeInteger(page) && page > 0
    ? Math.min(page, 10000) : 1;
}

export function choose<T extends string>(
  value: Query[string], options: readonly T[], fallback: T
): T {
  return options.find((option) => option === first(value)) ?? fallback;
}

export function likePattern(q: string): string {
  return "%" + q.replace(/[\\%_]/g, "\\$&") + "%";
}

export function pageInfo(total: number, requested: number, size: number) {
  const pageCount = Math.max(1, Math.ceil(total / size));
  const page = Math.min(Math.max(1, requested), pageCount);
  return { total, page, pageCount, offset: (page - 1) * size };
}

export function href(
  path: string, filters: Record<string, string | number>
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== "" && value !== "all") {
      params.set(key, String(value));
    }
  }
  const query = params.toString();
  return query ? path + "?" + query : path;
}