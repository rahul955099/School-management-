/**
 * Pagination contract shared by web, mobile and API.
 *
 * Wire format (query string), e.g.
 *   GET /students?page=2&pageSize=25&q=sharma&sort=name:asc&filter.status=Active&filter.grade=9&filter.grade=10
 *
 * - page is 1-based; pageSize is capped at MAX_PAGE_SIZE so no client can request unbounded lists.
 * - The server applies tenant scoping from the session before filtering; filters never widen scope.
 * - Responses use the existing Paginated<T> shape: { items, total, page, pageSize }.
 */
import { z } from "zod";

export const DEFAULT_PAGE_SIZE = 25;
export const MAX_PAGE_SIZE = 100;

const fieldName = z.string().regex(/^[A-Za-z][A-Za-z0-9_.]{0,63}$/, "Invalid field name");

export const sortSchema = z.object({ field: fieldName, direction: z.enum(["asc", "desc"]) });

export const pageQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(MAX_PAGE_SIZE).default(DEFAULT_PAGE_SIZE),
  /** Free-text search. Trimmed; empty means no search. */
  q: z.string().trim().max(120).optional(),
  sort: sortSchema.optional(),
  /** Exact-match filters; an array means "any of". */
  filters: z.record(fieldName, z.union([z.string().max(120), z.array(z.string().max(120)).max(50)])).optional(),
});

/** What callers pass (defaults optional). */
export type PageQueryInput = z.input<typeof pageQuerySchema>;
/** What implementations receive after parsing (defaults applied). */
export type PageQuery = z.output<typeof pageQuerySchema>;

/** Validates a paginated API response, e.g. pageResponseSchema(studentSchema). */
export const pageResponseSchema = <T extends z.ZodType>(item: T) =>
  z.object({
    items: z.array(item),
    total: z.number().int().min(0),
    page: z.number().int().min(1),
    pageSize: z.number().int().min(1).max(MAX_PAGE_SIZE),
  });

/** Serialises a page query to URLSearchParams in the wire format above. */
export function toSearchParams(input: PageQueryInput): URLSearchParams {
  const q = pageQuerySchema.parse(input);
  const p = new URLSearchParams();
  p.set("page", String(q.page));
  p.set("pageSize", String(q.pageSize));
  if (q.q) p.set("q", q.q);
  if (q.sort) p.set("sort", `${q.sort.field}:${q.sort.direction}`);
  for (const [k, v] of Object.entries(q.filters ?? {})) for (const x of Array.isArray(v) ? v : [v]) p.append(`filter.${k}`, x);
  return p;
}

/** Parses the wire format back into a validated PageQuery (used by the API and by tests). */
export function fromSearchParams(params: URLSearchParams): PageQuery {
  const filters: Record<string, string | string[]> = {};
  for (const [k, v] of params) {
    if (!k.startsWith("filter.")) continue;
    const key = k.slice("filter.".length);
    const prev = filters[key];
    filters[key] = prev === undefined ? v : Array.isArray(prev) ? [...prev, v] : [prev, v];
  }
  const sortRaw = params.get("sort");
  const [field, direction] = sortRaw ? sortRaw.split(":") : [];
  return pageQuerySchema.parse({
    page: params.get("page") ?? undefined,
    pageSize: params.get("pageSize") ?? undefined,
    q: params.get("q") ?? undefined,
    sort: sortRaw ? { field, direction } : undefined,
    filters: Object.keys(filters).length ? filters : undefined,
  });
}

/** Total number of pages for a response (at least 1, so "page 1 of 1" renders for empty lists). */
export const pageCount = (total: number, pageSize: number) => Math.max(1, Math.ceil(total / pageSize));

const cell = (row: object, field: string): unknown => (row as Record<string, unknown>)[field];

/**
 * In-memory equivalent of server-side pagination, with the same semantics the API must follow:
 * validate the query, filter (exact match, arrays = any of), search (case-insensitive across
 * top-level text/number fields), sort (numbers numerically, text with Indian-English collation),
 * then slice. A page beyond the end returns an empty `items` array with the real `total`.
 */
export function paginate<T extends object>(rows: readonly T[], input: PageQueryInput): { items: T[]; total: number; page: number; pageSize: number } {
  const q = pageQuerySchema.parse(input);
  let out = rows.filter((r) =>
    Object.entries(q.filters ?? {}).every(([k, v]) => {
      const actual = String(cell(r, k) ?? "");
      return Array.isArray(v) ? v.includes(actual) : actual === v;
    }),
  );
  if (q.q) {
    const needle = q.q.toLowerCase();
    out = out.filter((r) => Object.values(r).some((v) => (typeof v === "string" || typeof v === "number") && String(v).toLowerCase().includes(needle)));
  }
  if (q.sort) {
    const { field, direction } = q.sort;
    const dir = direction === "asc" ? 1 : -1;
    const collator = new Intl.Collator("en-IN", { numeric: true, sensitivity: "base" });
    out = [...out].sort((a, b) => {
      const x = cell(a, field),
        y = cell(b, field);
      if (x == null || y == null) return x == null ? (y == null ? 0 : 1) : -1; // empty values last
      return dir * (typeof x === "number" && typeof y === "number" ? x - y : collator.compare(String(x), String(y)));
    });
  }
  const start = (q.page - 1) * q.pageSize;
  return { items: out.slice(start, start + q.pageSize), total: out.length, page: q.page, pageSize: q.pageSize };
}
