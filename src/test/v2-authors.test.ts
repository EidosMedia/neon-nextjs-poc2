import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  appendAuthorItems,
  authorItemsPosition,
  authorItemsExhausted,
  authorItemsSearchParams,
  hasMoreAuthorItems,
} from '@/lib/authorItems';
import { componentNodeId } from '@/lib/componentNodeId';
import { authorInitials, authorPhotoUrl, authorSummary, authorTags, isAuthorPagePath, withAuthorPageSlash } from '@/lib/authors';
import { AuthorComponent, EmbeddedAuthors } from '@/app/_v2/leaves/AuthorComponent';
import {
  contactIconUrl,
  embeddedAuthorsToShow,
  isSafeContactUri,
  resolveAuthorSettings,
  resolveAuthorView,
  resolveEmbeddedAuthors,
  type AuthorNodeModel,
} from '@/lib/authors';

const model: AuthorNodeModel = {
  title: 'Quincy Quill',
  summary: 'Reports on the sea.',
  url: '/author/1abc/quincy-quill',
  attributes: {
    authorMeta: {
      authorKind: 'EDITORIAL_USER',
      authorName: 'Quincy Quill',
      authorsMetadata: {
        nickName: '<p>The <em>Quill</em></p>',
        contacts: [
          { label: 'Mail', icon: 'mail', uri: 'mailto:q@example.com' },
          { label: 'Evil', icon: 'x', uri: 'javascript:alert(1)' },
          { label: 'Site', icon: '../bad', uri: 'https://example.com/q' },
        ],
      },
    },
    linkedAuthors: [
      { id: 'a', name: 'Quincy Quill', url: '/author/1abc/quincy-quill' },
      { id: 'b', name: 'Bad Link', url: 'javascript:alert(1)' },
    ],
  },
};

const render = (attributes: Record<string, unknown>, node: AuthorNodeModel | null = model) =>
  renderToStaticMarkup(createElement(AuthorComponent, { attributes, model: node }));

describe('author component settings', () => {
  test('uses the defaults for a missing or damaged value', () => {
    expect(resolveAuthorSettings(undefined)).toEqual({ align: 'left', look: 'simple', contacts: 'off' });
    expect(resolveAuthorSettings({ align: 'middle', look: 1, contacts: 'maybe' })).toEqual({
      align: 'left',
      look: 'simple',
      contacts: 'off',
    });
    expect(resolveAuthorSettings({ align: 'right', look: 'summary', contacts: 'on' })).toEqual({
      align: 'right',
      look: 'summary',
      contacts: 'on',
    });
  });

  test('the embedding flag is off unless it is a known value', () => {
    expect(resolveEmbeddedAuthors(undefined)).toBe('off');
    expect(resolveEmbeddedAuthors('name-right')).toBe('name-right');
    expect(resolveEmbeddedAuthors('all')).toBe('off');
  });
});

describe('author contacts', () => {
  test('only https, mailto and tel links are accepted, the icon only by a plain name', () => {
    expect(isSafeContactUri('https://example.com')).toBe(true);
    expect(isSafeContactUri('mailto:q@example.com')).toBe(true);
    expect(isSafeContactUri('tel:+3912345')).toBe(true);
    expect(isSafeContactUri('http://example.com')).toBe(false);
    expect(isSafeContactUri('javascript:alert(1)')).toBe(false);
    expect(isSafeContactUri('https://exa mple.com')).toBe(false);
    expect(contactIconUrl('instagram')).toBe('/shared/uicomponents/icons/contacts/instagram.svg');
    expect(contactIconUrl('../x')).toBeUndefined();
  });
});

describe('AuthorComponent', () => {
  test('renders nothing for an empty component or an Author that is not delivered', () => {
    expect(render({}, null)).toBe('');
    expect(render({}, {})).toBe('');
  });

  test('the simple look is the name, linked to the author page, aligned as set, without summary and contacts', () => {
    const html = render({ align: 'center', look: 'simple', contacts: 'off' }, { ...model, attributes: { authorMeta: { authorName: 'Quincy Quill' } } });
    expect(html).toContain('v2-author--center');
    expect(html).toContain('href="/author/1abc/quincy-quill"');
    expect(html).toContain('>Quincy Quill<');
    expect(html).not.toContain('Reports on the sea');
    expect(html).not.toContain('v2-author__contacts');
  });

  test('the nickname replaces the name as the text of the anchor', () => {
    const html = render({});
    expect(html).toContain('The <em>Quill</em>');
    expect(html).not.toContain('>Quincy Quill<');
  });

  test('a link of the nickname is not nested in the link of the author', () => {
    const linked = {
      ...model,
      attributes: {
        ...model.attributes,
        authorMeta: {
          ...model.attributes?.authorMeta,
          authorsMetadata: { nickName: '<p>The <a href="https://quill.example">Quill</a></p>', contacts: [] },
        },
      },
    } as AuthorNodeModel;
    const html = render({}, linked);
    expect(html.match(/<a /g)).toHaveLength(1);
    expect(html).toContain('The Quill');
  });

  test('a nickname with links up to the visible limit is kept, not replaced by the name', () => {
    const links = Array.from({ length: 9 }, () => '<a href="https://quill.example/x">aaaaaaaaaaaaaaaaaaaa</a>').join(' ');
    const linked = {
      ...model,
      attributes: {
        ...model.attributes,
        authorMeta: { ...model.attributes?.authorMeta, authorsMetadata: { nickName: `<p>${links}</p>`, contacts: [] } },
      },
    } as AuthorNodeModel;
    const html = render({}, linked);
    expect(html).toContain('aaaaaaaaaaaaaaaaaaaa');
    expect(html).not.toContain('>Quincy Quill<');
  });

  test('the summary look adds the citation of the summary', () => {
    expect(render({ look: 'summary' })).toContain('“Reports on the sea.”');
  });

  test('the contacts are shown in order with the 14x14 icon, and the unsafe ones are dropped', () => {
    const html = render({ contacts: 'on' });
    expect(html).toContain('href="mailto:q@example.com"');
    expect(html).toContain('src="/shared/uicomponents/icons/contacts/mail.svg" width="14" height="14"');
    expect(html).not.toContain('javascript:');
    expect(html).not.toContain('Evil');
    expect(html).toContain('Site');
    expect(html).not.toContain('../bad');
  });

  test('the name, the summary and the contacts are one aligned block with the contacts as a list under the name', () => {
    const html = render({ align: 'right', look: 'summary', contacts: 'on' });
    const body = html.slice(html.indexOf('v2-author__body'));
    expect(html).toContain('v2-author--right');
    expect(body.indexOf('v2-author__name')).toBeLessThan(body.indexOf('v2-author__summary'));
    expect(body.indexOf('v2-author__summary')).toBeLessThan(body.indexOf('<ul class="v2-author__contacts"'));
    expect(body.match(/<li>/g)).toHaveLength(2);
  });

  test('the circle of the photo is in the link of the name, before the name; no photo, no circle', () => {
    const withPhoto: AuthorNodeModel = {
      ...model,
      links: { system: { mainPicture: [{ dynamicCropsResourceUrls: { AuthorPortrait_small: '/p', AuthorSquare_small: '/sq?s=1' } }] } },
    };
    const html = render({}, withPhoto);
    expect(html).toContain('<img class="v2-author__photo" src="/sq?s=1" alt=""/>');
    expect(html.indexOf('v2-author__photo')).toBeGreaterThan(html.indexOf('rel="author"'));
    expect(html.indexOf('v2-author__photo')).toBeLessThan(html.indexOf('Quill'));
    expect(render({})).not.toContain('v2-author__photo');
    const unsafe: AuthorNodeModel = { ...model, links: { system: { mainPicture: [{ dynamicCropsResourceUrls: { AuthorSquare_small: 'javascript:x' } }] } } };
    expect(render({}, unsafe)).not.toContain('v2-author__photo');
  });

  test('the summary is the one of the node, else the text of the summary element of its content', () => {
    const content = { elements: [{ nodeType: 'story', elements: [{ nodeType: 'summary', elements: [{ nodeType: 'p', elements: [{ nodeType: 'plainText', value: 'Reports  on' }, { nodeType: 'plainText', value: 'the sea.' }] }] }] }] };
    expect(authorSummary({ summary: ' From the node ', files: { content: { data: content } } })).toBe('From the node');
    expect(authorSummary({ files: { content: { data: content } } })).toBe('Reports on the sea.');
    expect(authorSummary({ title: 'Plain' })).toBeUndefined();
  });

  test('the view of an Author falls back to the title when the author attributes are missing', () => {
    expect(resolveAuthorView({ title: 'Plain' })).toMatchObject({ name: 'Plain', contacts: [] });
  });
});

describe('Authors of an embedded story', () => {
  test('off shows nothing, on and name-right show the Authors that the delivery gives', () => {
    expect(embeddedAuthorsToShow('off', model)).toEqual([]);
    expect(embeddedAuthorsToShow('on', model)).toHaveLength(2);
    expect(renderToStaticMarkup(createElement(EmbeddedAuthors, { mode: 'off', model }))).toBe('');
    expect(renderToStaticMarkup(createElement(EmbeddedAuthors, { mode: undefined, model }))).toBe('');
    const right = renderToStaticMarkup(createElement(EmbeddedAuthors, { mode: 'name-right', model }));
    expect(right).toContain('v2-embedded-authors--right');
    // name-right shows the names only: no link, the names of the item are not clickable
    expect(right).not.toContain('<a ');
    expect(right).not.toContain('javascript:');
    expect(right).toContain('Bad Link');
    expect(renderToStaticMarkup(createElement(EmbeddedAuthors, { mode: 'on', model }))).toContain('href="/author/1abc/quincy-quill"');
  });

  test('a story without linked Authors shows nothing', () => {
    expect(renderToStaticMarkup(createElement(EmbeddedAuthors, { mode: 'on', model: { title: 'x' } }))).toBe('');
  });
});

describe('the node that a component points to', () => {
  const ID = '0800-222d62b868e1-850e1ba1916c-1029';

  test('the targetId of the delivery wins, also when the href is normalized', () => {
    expect(componentNodeId({ targetId: ID, href: '#neon%3A%2F%2F0800-222d62b868e1-850e1ba1916c-1029' })).toBe(ID);
  });

  test('the href is the fallback, in the normalized, plain and url forms', () => {
    expect(componentNodeId({ href: '#neon%3A%2F%2F' + ID })).toBe(ID);
    expect(componentNodeId({ href: 'neon://' + ID })).toBe(ID);
    expect(componentNodeId({ href: '/api/nodes/' + ID + '/' })).toBe(ID);
  });

  test('nothing for an empty component or a value that is not an id', () => {
    expect(componentNodeId(undefined)).toBeUndefined();
    expect(componentNodeId({ href: '' })).toBeUndefined();
    expect(componentNodeId({ targetId: 'abc', href: '#neon%3A%2F%2F' })).toBeUndefined();
  });
});

describe('the links of an Author page', () => {
  const shortId = '1abcdefghijklm';

  test('the address of an Author page is served with its trailing slash, the other addresses are unchanged', () => {
    expect(withAuthorPageSlash(`/author/${shortId}/quincy-quill`)).toBe(`/author/${shortId}/quincy-quill/`);
    expect(withAuthorPageSlash(`/author/${shortId}/quincy-quill/2?x=1`)).toBe(`/author/${shortId}/quincy-quill/2/?x=1`);
    expect(withAuthorPageSlash(`/author/${shortId}/quincy-quill/`)).toBe(`/author/${shortId}/quincy-quill/`);
    expect(withAuthorPageSlash('/about')).toBe('/about');
    expect(withAuthorPageSlash('https://example.com/author/x')).toBe('https://example.com/author/x');
  });

  test('only a path of an Author page is recognised: a short id, a slug, and a path from the site root', () => {
    expect(isAuthorPagePath(`/author/${shortId}/quincy-quill`)).toBe(true);
    expect(isAuthorPagePath(`/author/${shortId}/quincy-quill/3`)).toBe(true);
    expect(isAuthorPagePath('/author/1abc/quincy-quill')).toBe(false);
    expect(isAuthorPagePath('/about')).toBe(false);
    expect(isAuthorPagePath(`https://example.com/author/${shortId}/quincy-quill`)).toBe(false);
  });

  test('the position of the next item is the one of the page the model gave, for a plain listing only', () => {
    expect(authorItemsPosition(20, 10, '')).toBe(30);
    expect(authorItemsPosition(20, 10, 'sea')).toBe(10);
    expect(authorItemsPosition(0, 0, '')).toBe(0);
  });
});

describe('the content of the page of an Author', () => {
  const authorId = '0800-222d62b868e1-850e1ba1916c-1029';

  test('the listing is the articles and liveblogs of the Author, by first publication, 20 a page', () => {
    const params = authorItemsSearchParams({ authorId });

    expect(params.getAll('baseType')).toEqual(['article', 'liveblog']);
    expect(params.get('param.authors')).toBe(authorId);
    expect(params.get('sorting')).toBe('-pubInfo.firstPublicationTime');
    expect(params.get('limit')).toBe('20');
    expect(params.get('offset')).toBe('0');
    expect(params.has('query')).toBe(false);
  });

  test('a text search keeps the condition on the Author and the order of the search page', () => {
    const params = authorItemsSearchParams({ authorId, query: '  sea  ', offset: 40 });

    expect(params.get('query')).toBe('sea');
    expect(params.get('param.authors')).toBe(authorId);
    expect(params.has('sorting')).toBe(false);
    expect(params.get('offset')).toBe('40');
  });

  test('a blank text is the plain listing and a negative offset is the first page', () => {
    const params = authorItemsSearchParams({ authorId, query: '   ', offset: -5 });

    expect(params.has('query')).toBe(false);
    expect(params.get('sorting')).toBe('-pubInfo.firstPublicationTime');
    expect(params.get('offset')).toBe('0');
  });

  test('more content is read until the counted one is loaded', () => {
    expect(hasMoreAuthorItems(20, 45)).toBe(true);
    expect(hasMoreAuthorItems(45, 45)).toBe(false);
    expect(hasMoreAuthorItems(0, undefined)).toBe(false);
  });

  test('the reading stops on a short page or on a page with nothing new, so a count above the content does not loop', () => {
    const item = (id: string) => ({ nodeData: { id } });
    // the search counts the same story twice (two places): 20 asked, 1 shown, the next page has only the same story
    expect(authorItemsExhausted([item('a')], [item('a')], 1)).toBe(true);
    expect(authorItemsExhausted([item('a')], [item('a'), item('a')], 0)).toBe(true);
    const full = Array.from({ length: 20 }, (_, i) => item(`n${i}`));
    expect(authorItemsExhausted([item('a')], full, 1)).toBe(false);
    expect(authorItemsExhausted(full, full, 20)).toBe(true);
  });

  test('a page is appended without repeating a content already shown', () => {
    const current = [{ nodeData: { id: 'a' } }, { nodeData: { id: 'b' } }];
    const next = [{ nodeData: { id: 'b' } }, { nodeData: { id: 'c' } }];

    expect(appendAuthorItems(current, next).map(item => item.nodeData?.id)).toEqual(['a', 'b', 'c']);
  });
});

describe('the biography of an Author', () => {
  test('the photo is the square crop of the main picture, else any square, else the first crop', () => {
    const links = (crops: Record<string, string>) => ({ system: { mainPicture: [{ dynamicCropsResourceUrls: crops }] } });

    expect(authorPhotoUrl({ links: links({ AuthorPortrait_large: '/p', AuthorSquare_large: '/s' }) })).toBe('/s');
    expect(authorPhotoUrl({ links: links({ Wide_large: '/w', Square_small: '/q' }) })).toBe('/q');
    expect(authorPhotoUrl({ links: links({ Wide_large: '/w' }) })).toBe('/w');
    expect(
      authorPhotoUrl({ links: { hyperlink: { image: [{ dynamicCropsResourceUrls: { AuthorPortrait_small: '/p', AuthorSquare_small: '/h' } }] } } }),
    ).toBe('/h');
    expect(authorPhotoUrl({ links: {} })).toBeUndefined();
    expect(authorPhotoUrl(null)).toBeUndefined();
  });

  test('the initials are the first letters of the first and the last word', () => {
    expect(authorInitials('Sample Author')).toBe('SA');
    expect(authorInitials(' quincy  ')).toBe('Q');
    expect(authorInitials('Ana Maria de Souza')).toBe('AS');
    expect(authorInitials(undefined)).toBe('');
  });

  test('the tags are the strings of the tag families, without repeats', () => {
    expect(authorTags({ tags: ['economy', 'markets'], keywords: ['markets', 'work', 3 as unknown as string] })).toEqual([
      'economy',
      'markets',
      'work',
    ]);
    expect(authorTags({ tags: [] })).toEqual([]);
    expect(authorTags(undefined)).toEqual([]);
  });
});
