/**
 * The queries of the page of an Author (NEON-2778). The first page of content is in the model of the page; the older
 * content and the full text search go through the site search (`/api/search`), the same one of the search page, with
 * the condition on the `authors` field that the check-in keeps with the family reference of the Author.
 */
export const AUTHOR_ITEMS_PAGE_SIZE = 20;

/** The content types listed on the page of an Author: the articles and the liveblogs, with their subtypes. */
export const AUTHOR_ITEMS_BASE_TYPES = ['article', 'liveblog'] as const;

/** Order of the listing without a query: the first publication, the newest first (the order of the model). */
export const AUTHOR_ITEMS_ORDER = '-pubInfo.firstPublicationTime';

export type AuthorItemsQuery = {
  /** The canonical family reference of the Author, as the check-in keeps it in the authors of the content. */
  authorId: string;
  /** Full text query; empty for the plain listing. */
  query?: string;
  offset?: number;
  limit?: number;
};

/**
 * The parameters of the site search for the content of an Author. With a text the order is the one of the search page
 * (relevance, recent boosted: no `sorting`); without it the content is listed by first publication, newest first, as
 * in the model of the page.
 */
export function authorItemsSearchParams({
  authorId,
  query,
  offset = 0,
  limit = AUTHOR_ITEMS_PAGE_SIZE,
}: AuthorItemsQuery): URLSearchParams {
  const params = new URLSearchParams();
  const text = query?.trim() ?? '';
  if (text) params.append('query', text);
  AUTHOR_ITEMS_BASE_TYPES.forEach(baseType => params.append('baseType', baseType));
  params.append('param.authors', authorId);
  if (!text) params.append('sorting', AUTHOR_ITEMS_ORDER);
  params.append('limit', String(limit));
  params.append('offset', String(Math.max(0, offset)));
  return params;
}

/** More content to read: the ones loaded are fewer than the ones the search counted. */
export const hasMoreAuthorItems = (loaded: number, total: number | undefined): boolean =>
  typeof total === 'number' && loaded < total;

/**
 * The position in the content of the Author of the next item to read: a plain listing goes on from the first item of the
 * page that the model gave (`start`); a text search counts its own results from zero.
 */
export const authorItemsPosition = (start: number, loaded: number, query: string): number =>
  query ? loaded : start + loaded;

type Identified = { nodeData?: { id?: string } };

/** Adds a page of results, never twice the same content (a new publication can move the next page by one). */
export function appendAuthorItems<T extends Identified>(current: T[], next: T[]): T[] {
  const seen = new Set(current.map(item => item.nodeData?.id));
  return [...current, ...next.filter(item => !seen.has(item.nodeData?.id))];
}

/**
 * There is nothing more to read after this page: it is the last one (shorter than asked), or it brings nothing that is
 * not already shown. The count of the search can be higher than the content that is listed (the same story is found more
 * than once, once for each place where it is published), so the count alone would ask for the next page for ever.
 */
export function authorItemsExhausted<T extends Identified>(
  current: T[],
  page: T[],
  offset: number,
  limit = AUTHOR_ITEMS_PAGE_SIZE,
): boolean {
  if (page.length < limit) return true;
  if (offset === 0) return false;
  const seen = new Set(current.map(item => item.nodeData?.id));
  return page.every(item => seen.has(item.nodeData?.id));
}
