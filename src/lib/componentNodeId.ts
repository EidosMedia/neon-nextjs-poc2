const NEON_ID_RE = /(?:^|\/)([0-9a-f]{4}-[0-9a-f]{12}-[0-9a-f]{12}-\d+)(?:\/|$)/i;

/**
 * The id of the Neon node that a component points to. The delivery gives it as `targetId`; the `href` is only a fallback
 * because it may be normalized (`#neon%3A%2F%2F<id>`, or the URL of the node), in which case the id is not preceded by a `/`.
 */
export function componentNodeId(attributes: Record<string, string> | undefined): string | undefined {
  const target = attributes?.targetId;
  if (target && NEON_ID_RE.test(target)) return target.match(NEON_ID_RE)?.[1];
  let href = attributes?.href ?? '';
  try {
    href = decodeURIComponent(href);
  } catch {
    /* keep the raw value */
  }
  return href.replace(/^#/, '').match(NEON_ID_RE)?.[1];
}
