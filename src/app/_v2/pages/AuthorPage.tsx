import type { BaseModel, PageData, WebpageNodeModel } from '@eidosmedia/neon-frontoffice-ts-sdk';
import type { ArticleModel } from '@/types/models';
import { findElementsInContentJson } from '@/utilities/content';
import PageShell from '../chrome/PageShell';
import ZoneRenderer from '../zones/ZoneRenderer';
import { AuthorContacts } from '../leaves/AuthorComponent';
import LeafBody from '../leaves/LeafBody';
import { heroImage } from '../leaves/heroImage';
import { loadContent } from '../leaves/loadContent';
import { renderInline } from '../zones/ZoneTitle';
import AuthorItems from './AuthorItems';
import {
  authorInitials,
  authorPhotoUrl,
  authorTags,
  resolveAuthorView,
  type AuthorNodeModel,
} from '@/lib/authors';

type PageProps = { data: PageData<BaseModel> };

type NodeWithSys = AuthorNodeModel & { id?: string; sys?: { baseType?: string } };
type El = { nodeType?: string; elements?: El[] };

/**
 * The page of an Author (NEON-2778). Its model is the one of an article page: the root node is the Author and its
 * children are the latest stories that mention it. The page has two parts, separated by a rule:
 *
 * - the biography: the photo (or the initials), the name, the nickname as the line under it, the short biography and the
 *   biography of the story of the Author, the tags, the contacts as buttons with their icons and the number of articles;
 * - the articles of the Author (`AuthorItems`): the latest ones, in a grid, with the search box, the older ones read by
 *   the page while it is scrolled.
 *
 * The legacy page of a free text author has no Author node: it is custom data whose children are on the model, and lists
 * the content only.
 */
async function AuthorPage({ data }: PageProps) {
  const root = data.model.data as unknown as NodeWithSys;
  const children = data.model.data.children ?? (data.model as unknown as { children?: string[] }).children ?? [];
  const nodes = children
    .map(id => data.model.nodes[id] as unknown as NodeWithSys | undefined)
    .filter((n): n is NodeWithSys => Boolean(n));
  const isAuthor = root.sys?.baseType === 'author' && Boolean(root.id);
  const view = isAuthor ? resolveAuthorView(root) : undefined;

  if (!isAuthor || !view) {
    return (
      <PageShell data={data}>
        <div className="v2-container">
          {nodes.length > 0 && (
            <ZoneRenderer data={data} items={nodes as unknown as WebpageNodeModel[]} composition="datedListing" />
          )}
        </div>
      </PageShell>
    );
  }

  const total = (data.model as unknown as { authorItemsCount?: number }).authorItemsCount ?? nodes.length;
  const start = (data.model as unknown as { authorItemsOffset?: number }).authorItemsOffset ?? 0;
  const siteLabel = data.siteNode?.attributes?.sitename || data.siteData?.siteName || data.siteNode?.name;

  // the biography of the story of the Author: the short one (summary) and the long one (text)
  const author = await loadContent(root as unknown as ArticleModel & { id: string });
  const content = author.files?.content?.data;
  const [summaryEl] = content ? (findElementsInContentJson(['summary'], content) as El[]) : [];
  const [textEl] = content ? (findElementsInContentJson(['text'], content) as El[]) : [];
  const summary = summaryEl ? ({ ...summaryEl, nodeType: 'text' } as unknown as typeof textEl) : undefined;
  // the square crop of the picture of the Author, else the one of the image group of its story
  const photo = authorPhotoUrl(root as { links?: unknown }) ?? heroImage(author as unknown as ArticleModel, 'AuthorSquare_large');
  const tags = authorTags(root.attributes);

  return (
    <PageShell data={data}>
      <div className="v2-container v2-author-page">
        <header className="v2-author-page__head" data-testid="author-page-head">
          <div className="v2-author-page__photo" aria-hidden={photo ? undefined : true}>
            {photo ? <img src={photo} alt={view.name} /> : <span>{authorInitials(view.name)}</span>}
          </div>
          <div className="v2-author-page__who">
            <p className="v2-author-page__kicker">Author</p>
            <h1 className="v2-author-page__name">{view.name}</h1>
            {view.nickName && <p className="v2-author-page__nick">{renderInline(view.nickName)}</p>}
            <div className="v2-author-page__bio">
              {summary && (
                <LeafBody
                  article={author as unknown as ArticleModel}
                  pageNodes={data.model.nodes}
                  text={summary as never}
                  className="v2-author-page__lead"
                />
              )}
              {textEl && (
                <LeafBody
                  article={author as unknown as ArticleModel}
                  pageNodes={data.model.nodes}
                  text={textEl as never}
                  className="v2-author-page__text"
                />
              )}
              {!summary && !textEl && view.summary && <p>{view.summary}</p>}
            </div>
            {tags.length > 0 && (
              <ul className="v2-author-page__tags" aria-label="Topics">
                {tags.map(tag => (
                  <li key={tag}>{tag}</li>
                ))}
              </ul>
            )}
            <AuthorContacts contacts={view.contacts} />
            <p className="v2-author-page__stats">
              {total} {total === 1 ? 'article' : 'articles'}
              {siteLabel ? ` · Writing for ${siteLabel}` : ''}
            </p>
          </div>
        </header>
        <AuthorItems authorId={root.id as string} authorName={view.name} initial={nodes.map(nodeData => ({ nodeData }))} total={total} start={start} />
      </div>
    </PageShell>
  );
}

export default AuthorPage;
