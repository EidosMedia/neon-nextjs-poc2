'use client';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import type { WebpageNodeModel } from '@eidosmedia/neon-frontoffice-ts-sdk';
import { isSafeHref } from '@/lib/accessories/sanitizeZoneSummary';
import {
  appendAuthorItems,
  authorItemsExhausted,
  authorItemsPosition,
  authorItemsSearchParams,
  hasMoreAuthorItems,
} from '@/lib/authorItems';
import SearchIcon from '../chrome/SearchIcon';
import { resolveTeaserFields } from '../lib/itemView';
import { formatRefDate } from '../special/searchLogic';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Result = { nodeData: any; highlights?: Record<string, string[]> };

type Props = {
  /** The canonical family reference of the Author, the condition of every query. */
  authorId: string;
  authorName: string;
  /** The first page of content, from the model of the page. */
  initial: Result[];
  /** How much content the Author has (the count of the model). */
  total: number;
  /** The position of the first item of the page the model gave, in the content of the Author (0 on the first page). */
  start?: number;
};

/** A story of the Author: picture 3:2, kicker, headline kept to two lines, date. */
function AuthorCard({ node }: { node: any }) {
  const fields = resolveTeaserFields(node as WebpageNodeModel, 'Wide_small');
  const href = fields.href && isSafeHref(fields.href) ? fields.href : '#';
  return (
    <article className="v2-author-card" data-testid="author-card">
      <Link href={href} className="v2-author-card__media" tabIndex={-1} aria-hidden="true">
        {fields.imageUrl ? <img alt="" decoding="async" loading="lazy" src={fields.imageUrl} /> : <span />}
      </Link>
      {fields.kicker && <p className="v2-author-card__kicker">{fields.kicker}</p>}
      <h3 className="v2-author-card__title">
        <Link href={href}>{fields.title}</Link>
      </h3>
      {fields.date && <p className="v2-author-card__date">{formatRefDate(fields.date)}</p>}
    </article>
  );
}

/**
 * The stories of an Author, in a grid, the latest first: the first page is the one of the model, the older ones are read
 * 20 at a time with the site search while the reader scrolls down or asks for more, until there are no more. The search
 * box looks for a text in the full text of the articles and liveblogs of the Author, with the rules of the search page
 * (the stories of the Author only); emptied, it gives the latest stories again.
 */
export default function AuthorItems({ authorId, authorName, initial, total, start = 0 }: Props) {
  const id = useId();
  const [items, setItems] = useState<Result[]>(initial);
  const [count, setCount] = useState<number>(total);
  const [text, setText] = useState('');
  const [activeQuery, setActiveQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  // the last page read brought nothing new: the search is not asked again for the same page
  const [exhausted, setExhausted] = useState(false);
  const itemsRef = useRef<Result[]>(initial);
  const sentinel = useRef<HTMLButtonElement>(null);
  // a search that is replaced by another one must not write its late answer
  const generation = useRef(0);

  const load = useCallback(
    async (query: string, offset: number) => {
      const mine = ++generation.current;
      setLoading(true);
      setFailed(false);
      if (offset === 0) setExhausted(false);
      try {
        const response = await fetch(`/api/search?${authorItemsSearchParams({ authorId, query, offset })}`);
        if (!response.ok) throw new Error(String(response.status));
        const body = await response.json();
        if (mine !== generation.current) return;
        const page: Result[] = body.result ?? [];
        const done = authorItemsExhausted(itemsRef.current, page, offset);
        const next = offset === 0 ? page : appendAuthorItems(itemsRef.current, page);
        // at the end the count is what is listed (the search can count a story once for each place it is published)
        const counted = typeof body.count === 'number' ? body.count : offset + page.length;
        setCount(done ? authorItemsPosition(start, next.length, query) : counted);
        setExhausted(done);
        itemsRef.current = next;
        setItems(next);
      } catch {
        if (mine === generation.current) setFailed(true);
      } finally {
        if (mine === generation.current) setLoading(false);
      }
    },
    [authorId, start],
  );

  const more = hasMoreAuthorItems(authorItemsPosition(start, items.length, activeQuery), count) && !failed && !exhausted;

  // the next page is read when the button comes near the viewport, or when the reader asks for it
  useEffect(() => {
    const node = sentinel.current;
    if (!node || !more || loading || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver(
      entries => {
        if (entries.some(entry => entry.isIntersecting))
          void load(activeQuery, authorItemsPosition(start, items.length, activeQuery));
      },
      { rootMargin: '400px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [more, loading, load, activeQuery, items.length, start]);

  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const query = text.trim();
    setActiveQuery(query);
    void load(query, 0);
  };

  const clear = () => {
    setText('');
    if (activeQuery) {
      setActiveQuery('');
      void load('', 0);
    }
  };

  return (
    <section className="v2-author-items" aria-labelledby={`${id}-title`}>
      <div className="v2-author-items__head">
        <h2 id={`${id}-title`} className="v2-author-items__title">
          Articles by {authorName}
        </h2>
        <form className="v2-author-items__form" role="search" onSubmit={submit}>
          <label className="v2-visually-hidden" htmlFor={`${id}-q`}>
            Search the articles of {authorName}
          </label>
          <div className="v2-search__box">
            <SearchIcon size={16} />
            <input
              id={`${id}-q`}
              type="search"
              value={text}
              placeholder={`Search articles by ${authorName}`}
              className="v2-search__input"
              onChange={event => setText(event.target.value)}
            />
            {text && (
              <button type="button" className="v2-search__clear" aria-label="Clear search" onClick={clear}>
                <svg width="16" height="16" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                  <path d="M3 3l12 12M15 3L3 15" />
                </svg>
              </button>
            )}
          </div>
        </form>
      </div>

      {activeQuery && !loading && (
        <p className="v2-author-items__count" role="status">
          {count} {count === 1 ? 'result' : 'results'} for “{activeQuery}”
        </p>
      )}

      {items.length > 0 ? (
        <div className="v2-author-items__grid">
          {items.map(item => (
            <AuthorCard key={item.nodeData.id} node={item.nodeData} />
          ))}
        </div>
      ) : (
        !loading && (
          <p className="v2-author-page__empty" role="status">
            {activeQuery ? `There are no articles by ${authorName} for “${activeQuery}”.` : 'No articles yet.'}
          </p>
        )
      )}

      {loading && (
        <p className="v2-search__status" role="status">
          Loading data...
        </p>
      )}
      {failed && (
        <p className="v2-search__status" role="alert">
          The articles could not be loaded.{' '}
          <button type="button" className="v2-btn v2-btn--link" onClick={() => void load(activeQuery, activeQuery ? 0 : start + items.length)}>
            Try again
          </button>
        </p>
      )}
      {more && !loading && (
        <div className="v2-author-items__more">
          <button ref={sentinel} type="button" className="v2-btn" onClick={() => void load(activeQuery, authorItemsPosition(start, items.length, activeQuery))}>
            Load more stories
          </button>
        </div>
      )}
    </section>
  );
}
