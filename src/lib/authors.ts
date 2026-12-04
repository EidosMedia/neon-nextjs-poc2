import { sanitizeZoneSummary } from '@/lib/accessories/sanitizeZoneSummary';
import type { SummaryInline } from '@/lib/accessories/zoneHeadTypes';

/**
 * Author contract consumed from Neon (NEON-2778). An Author is a node of the base type `author`; its delivered
 * node carries `attributes.authorMeta` (what is specific of an Author) and a story carries its resolved Authors in
 * `attributes.linkedAuthors`. The page of an Author has the Author node as root and the content that mentions it as
 * children.
 */
export type AuthorContact = { label: string; icon: string; uri: string };

export type AuthorsMetadata = { nickName?: string; contacts?: AuthorContact[] };

/** `attributes.authorMeta`: the ids of the subject and of the associated users are internal and are not delivered. */
export type AuthorMeta = {
  authorKind?: string;
  authorName?: string;
  authorsMetadata?: AuthorsMetadata;
};

export type LinkedAuthor = { id: string; name: string; nickName?: string; url?: string; photo?: string };

export type AuthorNodeModel = {
  title?: string;
  summary?: string;
  url?: string;
  files?: { content?: { data?: ContentTextNode } };
  links?: unknown;
  attributes?: { authorMeta?: AuthorMeta; linkedAuthors?: LinkedAuthor[] } & Record<string, unknown>;
};

/** A node of the JSON content of a story, as far as the text of an element is concerned. */
export type ContentTextNode = { nodeType?: string; text?: string; value?: string; elements?: ContentTextNode[] };

const nodeText = (node: ContentTextNode | undefined): string =>
  (node?.elements ?? []).map(child => (child.elements ? nodeText(child) : (child.text ?? child.value ?? ''))).join(' ');

const findNode = (node: ContentTextNode | undefined, nodeType: string): ContentTextNode | undefined =>
  node?.nodeType === nodeType ? node : (node?.elements ?? []).map(child => findNode(child, nodeType)).find(Boolean);

/**
 * The short biography of an Author: the `summary` of its node, which the check-in fills from the story, else the text of
 * the `summary` element of the delivered content (an Author checked in before the hook existed has no node summary).
 */
export function authorSummary(model: AuthorNodeModel | null | undefined): string | undefined {
  const own = model?.summary?.trim();
  if (own) return own;
  const fromContent = nodeText(findNode(model?.files?.content?.data, 'summary')).replace(/\s+/g, ' ').trim();
  return fromContent || undefined;
}

export const AUTHOR_ALIGNS = ['left', 'center', 'right'] as const;
export const AUTHOR_LOOKS = ['simple', 'summary'] as const;
export const AUTHOR_CONTACTS = ['on', 'off'] as const;
export const EMBEDDED_AUTHORS = ['on', 'off', 'name-right'] as const;

export type AuthorAlign = (typeof AUTHOR_ALIGNS)[number];
export type AuthorLook = (typeof AUTHOR_LOOKS)[number];
export type AuthorContactsMode = (typeof AUTHOR_CONTACTS)[number];
export type EmbeddedAuthorsMode = (typeof EMBEDDED_AUTHORS)[number];

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

/** Rendering settings of an author component; a damaged or missing value falls back to the default. */
export function resolveAuthorSettings(attrs: Record<string, unknown> | undefined): {
  align: AuthorAlign;
  look: AuthorLook;
  contacts: AuthorContactsMode;
} {
  return {
    align: pick(attrs?.align, AUTHOR_ALIGNS, 'left'),
    look: pick(attrs?.look, AUTHOR_LOOKS, 'simple'),
    contacts: pick(attrs?.contacts, AUTHOR_CONTACTS, 'off'),
  };
}

/** Value of the `authors` flag of a story embedding; `off` (the default) when missing or damaged. */
export const resolveEmbeddedAuthors = (value: unknown): EmbeddedAuthorsMode => pick(value, EMBEDDED_AUTHORS, 'off');

const ICON_NAME = /^[a-z0-9][a-z0-9-]{0,39}$/;

/** Where the front office serves the SVG of the contact icons (the uicomponents service behind its proxy). */
export const CONTACT_ICONS_BASE = '/shared/uicomponents/icons/contacts';

/** The SVG of a contact icon, served by the uicomponents service through the front-office proxy. */
export function contactIconUrl(icon: string | undefined): string | undefined {
  return icon && ICON_NAME.test(icon) ? `${CONTACT_ICONS_BASE}/${icon}.svg` : undefined;
}

/** A contact link is rendered only for the schemes Neon accepts (`https`, `mailto`, `tel`), never for anything else. */
export function isSafeContactUri(raw: string | undefined): raw is string {
  if (!raw || raw.length > 2048 || /[\u0000-\u001f\u007f\s\\]/.test(raw)) return false;
  try {
    const { protocol } = new URL(raw);
    return protocol === 'https:' || protocol === 'mailto:' || protocol === 'tel:';
  } catch {
    return false;
  }
}

export function safeContacts(metadata: AuthorsMetadata | undefined): AuthorContact[] {
  return (metadata?.contacts ?? []).filter(
    (contact): contact is AuthorContact => !!contact?.label && isSafeContactUri(contact.uri),
  );
}

/** The nickname (sanitized rich text) as inline nodes, or undefined when it is empty. */
export function nickNameInline(html: string | undefined): SummaryInline[] | undefined {
  if (!html) return undefined;
  const paragraphs = sanitizeZoneSummary(html, { maxVisible: 200, maxSerialized: 8000 });
  if (!paragraphs) return undefined;
  const inline: SummaryInline[] = [];
  paragraphs.forEach((paragraph, index) => {
    if (index > 0) inline.push({ kind: 'text', text: ' ' });
    inline.push(...paragraph.children);
  });
  return inline;
}

/**
 * The path of an Author page as the backend gives it: `/<prefix>/<short id>/<slug>[/<page>]`, with its query or fragment
 * if any. The short id is the one of AuthorShortId (base 36, at most 25 characters).
 */
const AUTHOR_PAGE_PATH = /^\/[^/?#]+\/[0-9a-z]{13,25}\/[^/?#]+(?:\/[1-9][0-9]*)?\/?(?:[?#].*)?$/;

/** An Author page, as the backend answers its address (a slug that moved is answered with a redirect to it). */
export function isAuthorPagePath(href: string): boolean {
  return AUTHOR_PAGE_PATH.test(href);
}

/**
 * The address of an Author page with the trailing slash the front end serves it with (`trailingSlash`), so a link does
 * not take a redirect to it. Any other address is returned unchanged.
 */
export function withAuthorPageSlash(href: string): string {
  if (!isAuthorPagePath(href)) return href;
  const [, path, suffix] = /^([^?#]*)(.*)$/.exec(href) ?? [href, href, ''];
  return path.endsWith('/') ? href : `${path}/${suffix}`;
}

export type AuthorView = {
  name: string;
  url?: string;
  /** The anchor text: the nickname when there is one, the name otherwise. */
  nickName?: SummaryInline[];
  summary?: string;
  contacts: AuthorContact[];
  /** The square photo of the circle left of the name. */
  photo?: string;
};

/** The view of an Author from its delivered node; undefined when the node is not an Author the site can show. */
export function resolveAuthorView(model: AuthorNodeModel | null | undefined): AuthorView | undefined {
  const meta = model?.attributes?.authorMeta;
  const name = meta?.authorName || model?.title;
  if (!model || !name) return undefined;
  return {
    name,
    url: model.url || undefined,
    nickName: nickNameInline(meta?.authorsMetadata?.nickName),
    summary: authorSummary(model),
    contacts: safeContacts(meta?.authorsMetadata),
    photo: safePhoto(authorPhotoUrl(model)),
  };
}

/** A photo is loaded from a path of the site or from https only. */
export const safePhoto = (url: string | undefined): string | undefined =>
  url && (url.startsWith('/') || url.startsWith('https://')) && !/\s/.test(url) ? url : undefined;

/** The Authors of an embedded story to show, according to the flag; at most the 20 that the delivery gives. */
export function embeddedAuthorsToShow(
  mode: EmbeddedAuthorsMode,
  model: AuthorNodeModel | null | undefined,
): LinkedAuthor[] {
  if (mode === 'off') return [];
  return (model?.attributes?.linkedAuthors ?? []).filter(author => !!author?.name);
}

type Crops = { dynamicCropsResourceUrls?: Record<string, string> };

/**
 * The photo of an Author: the square crop of its picture (`AuthorSquare…`), else any square, else the first crop the
 * delivery gives, so a portrait that was only cropped some other way still shows. The picture of the Author story is a
 * hyperlink image (the one of its image group); a main or teaser picture is taken first when the node has one.
 */
export function authorPhotoUrl(model: { links?: unknown } | null | undefined): string | undefined {
  const links = model?.links as
    | { system?: { mainPicture?: Crops[]; teaserPicture?: Crops[] }; hyperlink?: { image?: Crops[] } }
    | undefined;
  const crops = [links?.system?.mainPicture?.[0], links?.system?.teaserPicture?.[0], ...(links?.hyperlink?.image ?? [])]
    .map(link => link?.dynamicCropsResourceUrls)
    .find(urls => urls && Object.keys(urls).length > 0);
  if (!crops) return undefined;
  const names = Object.keys(crops);
  const name =
    names.find(key => key.toLowerCase().startsWith('authorsquare')) ??
    names.find(key => key.toLowerCase().startsWith('square')) ??
    names[0];
  return name ? crops[name] : undefined;
}

/** The letters of the circle that stands for a missing photo: at most two, of the first and the last word. */
export function authorInitials(name: string | undefined): string {
  const words = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '';
  const first = words[0][0];
  const last = words.length > 1 ? words[words.length - 1][0] : '';
  return `${first}${last}`.toUpperCase();
}

/** The tags of an Author for the chips under the biography: the strings of the tag families the delivery gives. */
export function authorTags(attributes: Record<string, unknown> | undefined): string[] {
  const tags: string[] = [];
  for (const family of ['tags', 'keywords']) {
    const value = attributes?.[family];
    if (Array.isArray(value)) tags.push(...value.filter((tag): tag is string => typeof tag === 'string' && tag !== ''));
  }
  return [...new Set(tags)];
}

