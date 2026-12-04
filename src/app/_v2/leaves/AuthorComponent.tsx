import clsx from 'clsx';
import { isSafeHref } from '@/lib/accessories/sanitizeZoneSummary';
import type { SummaryInline } from '@/lib/accessories/zoneHeadTypes';
import {
  contactIconUrl,
  embeddedAuthorsToShow,
  resolveAuthorSettings,
  resolveAuthorView,
  resolveEmbeddedAuthors,
  withAuthorPageSlash,
  type AuthorContact,
  type AuthorNodeModel,
} from '@/lib/authors';
import { renderInline } from '../zones/ZoneTitle';

/** The inline nodes without their links, the text of the links kept (a link can not be nested in another one). */
function withoutLinks(nodes: SummaryInline[]): SummaryInline[] {
  return nodes.flatMap((node): SummaryInline[] => {
    if (node.kind === 'link') return withoutLinks(node.children);
    if (node.kind === 'mark') return [{ ...node, children: withoutLinks(node.children) }];
    return [node];
  });
}

type Attributes = Record<string, unknown> | undefined;

/** The contacts of an Author, in the order of the metadata, each with the 14x14 icon of its set. */
export function AuthorContacts({ contacts }: { contacts: AuthorContact[] }) {
  if (contacts.length === 0) return null;
  return (
    <ul className="v2-author__contacts">
      {contacts.map((contact, index) => {
        const icon = contactIconUrl(contact.icon);
        return (
          <li key={`${contact.uri}-${index}`}>
            <a href={contact.uri} rel="noopener noreferrer">
              {icon && <img className="v2-author__icon" src={icon} width={14} height={14} alt="" />}
              <span>{contact.label}</span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The author component of a story body (`author-component`, NEON-2778): the Author is rendered inline, the block placed
 * (left, centre or right) as the editor set, its text reading from the left but aligned to the right border in the box on the
 * right: the circle of the photo of the Author and the name or nickname, the citation of
 * the summary when the look is `summary`, and the contacts as a list under the name when they are on. The editor renderer
 * (`AuthorRenderer` in the `ui-custom` components) draws the same structure, so what is set there is what is seen here.
 * An empty component (a template placeholder) or an Author that is not published has no node and renders nothing.
 */
export function AuthorComponent({ attributes, model }: { attributes?: Attributes; model?: AuthorNodeModel | null }) {
  const view = resolveAuthorView(model);
  if (!view) return null;
  const { align, look, contacts } = resolveAuthorSettings(attributes);
  const href = view.url && isSafeHref(view.url) ? withAuthorPageSlash(view.url) : undefined;
  // the nickname is the text of the link of the author: its own links can not be nested in it
  const nickName = view.nickName && (href ? withoutLinks(view.nickName) : view.nickName);
  const text = nickName ? renderInline(nickName) : view.name;
  // the circle of the square photo, as high as the name, on its left
  const label = (
    <>
      {view.photo && <img className="v2-author__photo" src={view.photo} alt="" />}
      <span>{text}</span>
    </>
  );

  return (
    <aside className={clsx('v2-author', `v2-author--${align}`)} data-look={look} data-testid="author-component">
      <div className="v2-author__body">
        {href ? (
          <a className="v2-author__name" href={href} rel="author">
            {label}
          </a>
        ) : (
          <span className="v2-author__name">{label}</span>
        )}
        {look === 'summary' && view.summary && <p className="v2-author__summary">“{view.summary}”</p>}
        {contacts === 'on' && <AuthorContacts contacts={view.contacts} />}
      </div>
    </aside>
  );
}

/**
 * The Authors of a story that another story embeds, by the `authors` flag of the embedding: `on` lists them, `name-right`
 * shows only their names on the right, `off` (the default) nothing. Rendered next to the embedded item, not inside its
 * link, so the links of the Authors are not nested in another one.
 */
export function EmbeddedAuthors({ mode, model }: { mode: unknown; model?: AuthorNodeModel | null }) {
  const resolved = resolveEmbeddedAuthors(mode);
  const authors = embeddedAuthorsToShow(resolved, model);
  if (authors.length === 0) return null;
  return (
    <p className={clsx('v2-embedded-authors', resolved === 'name-right' && 'v2-embedded-authors--right')} data-testid="embedded-authors">
      {authors.map((author, index) => (
        <span key={author.id}>
          {index > 0 && ', '}
          {author.url && isSafeHref(author.url) && resolved === 'on' ? (
            <a href={withAuthorPageSlash(author.url)} rel="author">
              {author.name}
            </a>
          ) : (
            author.name
          )}
        </span>
      ))}
    </p>
  );
}
