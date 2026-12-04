import type { ContentElement } from '@eidosmedia/neon-frontoffice-ts-sdk';

const makeApiRequest = jest.fn();

jest.mock('next/headers', () => ({ headers: async () => ({ get: () => 'https://backend' }) }));
jest.mock('@/utilities/security', () => ({ getAuthOptions: async () => ({}) }));
jest.mock('@/services/uiComponentsServerLoader', () => ({ resolveServerComponent: async () => null }));

import { prepareBody } from '@/app/_v2/leaves/prepareBody';

const component = (nodeType: string, id: string, params: Record<string, string> = {}): ContentElement =>
  ({
    nodeType,
    attributes: { componentname: 'Renderer', href: `#neon%3A%2F%2F${id}`, targetId: id },
    elements: [
      {
        nodeType: `${nodeType}-params`,
        attributes: {},
        elements: Object.entries(params).map(([key, value]) => ({ nodeType: 'entry', attributes: { key, value }, elements: [] })),
      },
    ],
  }) as unknown as ContentElement;

describe('prepareBody', () => {
  beforeEach(() => {
    makeApiRequest.mockReset();
    makeApiRequest.mockImplementation(async (path: string) => ({
      ok: true,
      json: async () => ({ id: path.split('/').pop(), title: 'T' }),
    }));
    (globalThis as unknown as { connection: unknown }).connection = {
      makeApiRequest,
      redactSiteConfig: (data: unknown) => data,
    };
  });

  test('fetches the node of every embedded component, with the authors on or off (a story or a liveblog needs its model)', async () => {
    const text = {
      nodeType: 'text',
      attributes: {},
      elements: [
        component('story-component', '0800-222d62b868e1-850e1ba1916c-2001', { authors: 'off' }),
        component('story-component', '0800-222d62b868e1-850e1ba1916c-2002'),
        component('liveblog-component', '0800-222d62b868e1-850e1ba1916c-2003', { authors: 'on', authorContacts: 'on' }),
        component('author-component', '0800-222d62b868e1-850e1ba1916c-1029'),
      ],
    } as unknown as ContentElement;

    const { nodeDataMap } = await prepareBody(text, {});

    expect([...nodeDataMap.keys()].sort()).toEqual([
      '0800-222d62b868e1-850e1ba1916c-1029',
      '0800-222d62b868e1-850e1ba1916c-2001',
      '0800-222d62b868e1-850e1ba1916c-2002',
      '0800-222d62b868e1-850e1ba1916c-2003',
    ]);
    expect(makeApiRequest).toHaveBeenCalledTimes(4);
  });

  test('a component with no Neon id is not fetched', async () => {
    const text = {
      nodeType: 'text',
      attributes: {},
      elements: [{ nodeType: 'story-component', attributes: { componentname: 'Renderer' }, elements: [] }],
    } as unknown as ContentElement;

    const { nodeDataMap } = await prepareBody(text, {});

    expect(nodeDataMap.size).toBe(0);
    expect(makeApiRequest).not.toHaveBeenCalled();
  });
});
