import { cookies, headers } from 'next/headers';
import { connection as requestConnection } from 'next/server';
import { notFound, permanentRedirect, redirect } from 'next/navigation';
import { resolvePageComponent, resolveRenderTheme } from '../_themeRouter';
import LoggedUserBar from '../components/LoggedUserOverlay/LoggedUserBar';
import ViewportFrame from '../components/LoggedUserOverlay/ViewportFrame';
import type { Metadata } from 'next';
import { getAuthOptions } from '@/utilities/security';
import { isAuthorPagePath, withAuthorPageSlash } from '@/lib/authors';
import { siteThemeOf, withSiteTheme } from '@/lib/accessories/defaultThemeAccessories';
import { isV2Theme } from '@/lib/accessories/definitions';
import LegacyIsland from '../_v2/ui/LegacyIsland';
import { canShowStyleGuide } from '../_v2/ui/gate';
import * as DefaultPages from '../_v2';
import ContentBlockPage from '../_pages/ContentBlockPage';
import { fetchPageDataCached, fetchPageDataDirect, isUnavailablePageStatus, type CachedPageResult } from '@/utilities/pageCache';
import type { Site } from '@eidosmedia/neon-frontoffice-ts-sdk';
import { createElement } from 'react';
import { normalizeViewStatus, toSiteViewStatus, ViewStatus } from '@eidosmedia/neon-frontoffice-ts-sdk';

// Site, backend URL and view status come from request headers, so there is no static shell; LIVE content is cached in fetchPageDataCached.
export const instant = false;

/** Legacy themes keep their own style guide; v2 themes resolve the v2 one. */
function styleGuideElement(theme: string, site: Site | undefined) {
  const StyleGuide = resolvePageComponent('UIStyleGuide', theme) ?? DefaultPages.UIStyleGuide;
  return createElement(StyleGuide, { site });
}

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string[] }>;
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  await requestConnection();
  const currentHeaders = await headers();
  const hostname = currentHeaders.get('x-neon-backend-url');
  const siteName = currentHeaders.get('x-neon-site-name');
  const viewStatus = currentHeaders.get('x-neon-view-status') as string;
  const normalizedViewStatus = normalizeViewStatus(viewStatus);
  const siteViewStatus = toSiteViewStatus(normalizedViewStatus);
  const isLiveView = normalizedViewStatus === ViewStatus.LIVE;
  const path = currentHeaders.get('x-neon-pathname') as string;
  const slug = (await params).slug || [];
  const id = (await searchParams)?.id;

  if (slug && slug.length === 1) {
    const site = await connection.findSite(siteName ?? '');

    switch (slug[0]) {
      case 'ui': {
        const hasEditorialCookie = Boolean((await cookies()).get('editorialauth')?.value);
        if (!canShowStyleGuide(hasEditorialCookie, process.env.NODE_ENV)) notFound();
        const theme = siteThemeOf(site?.root);
        return (
          <div className="root" data-theme={resolveRenderTheme(theme)} data-engine={isV2Theme(resolveRenderTheme(theme)) ? 'v2' : undefined}>
            {styleGuideElement(theme, site)}
          </div>
        );
      }

      case 'search':
        if (site) {
          const theme = siteThemeOf(site.root);
          const SearchPage =
            (resolvePageComponent('SearchPage', theme) as React.ComponentType<{ data: typeof site }>) ??
            DefaultPages.SearchPage;
          return (
            <div className="root" data-theme={resolveRenderTheme(theme)} data-engine={isV2Theme(resolveRenderTheme(theme)) ? 'v2' : undefined}>
              <LegacyIsland enabled={isV2Theme(resolveRenderTheme(theme))}>
                <LoggedUserBar data={{ siteData: { ...site, viewStatus: siteViewStatus } }} />
              </LegacyIsland>
              <ViewportFrame theme={resolveRenderTheme(theme)} engine={isV2Theme(resolveRenderTheme(theme)) ? 'v2' : undefined}>
                <SearchPage data={site} />
              </ViewportFrame>
            </div>
          );
        }
      case 'about':
        if (site) {
          const theme = siteThemeOf(site.root);
          const AboutPage =
            (resolvePageComponent('AboutPage', theme) as React.ComponentType<{ data: typeof site }>) ??
            DefaultPages.AboutPage;
          return (
            <div className="root" data-theme={resolveRenderTheme(theme)} data-engine={isV2Theme(resolveRenderTheme(theme)) ? 'v2' : undefined}>
              <LegacyIsland enabled={isV2Theme(resolveRenderTheme(theme))}>
                <LoggedUserBar data={{ siteData: { ...site, viewStatus: siteViewStatus } }} />
              </LegacyIsland>
              <ViewportFrame theme={resolveRenderTheme(theme)} engine={isV2Theme(resolveRenderTheme(theme)) ? 'v2' : undefined}>
                <AboutPage data={site} />
              </ViewportFrame>
            </div>
          );
        }
      case 'login':
        if (site) {
          const theme = siteThemeOf(site.root);
          const LoginPage =
            (resolvePageComponent('LoginPage', theme) as React.ComponentType<{ data: typeof site }>) ??
            DefaultPages.LoginPage;
          return (
            <div className="root" data-theme={resolveRenderTheme(theme)} data-engine={isV2Theme(resolveRenderTheme(theme)) ? 'v2' : undefined}>
              <LegacyIsland enabled={isV2Theme(resolveRenderTheme(theme))}>
                <LoggedUserBar data={{ siteData: { ...site, viewStatus: siteViewStatus } }} />
              </LegacyIsland>
              <ViewportFrame theme={resolveRenderTheme(theme)} engine={isV2Theme(resolveRenderTheme(theme)) ? 'v2' : undefined}>
                <LoginPage data={site} />
              </ViewportFrame>
            </div>
          );
        }
    }
  }

  const auth = await getAuthOptions();
  const url = resolveUrl(hostname, path, id as string);

  let result: CachedPageResult | undefined;

  try {
    result = isLiveView ? await fetchPageDataCached(url, siteName ?? '', auth) : await fetchPageDataDirect(url, auth);
  } catch (error) {
    if (error && typeof error === 'object' && 'status' in error && isUnavailablePageStatus(error.status)) {
      notFound();
    }
    throw error;
  }

  if (!result || isUnavailablePageStatus(result.status)) {
    notFound();
  }

  // handle redirection; the address of an Author page that moved to its current slug is a permanent redirect with the slash
  if (result.redirectLocation) {
    if (isAuthorPagePath(result.redirectLocation)) permanentRedirect(withAuthorPageSlash(result.redirectLocation));
    redirect(result.redirectLocation);
  }

  const siteLive = await connection.findSite(siteName ?? '', toSiteViewStatus(ViewStatus.LIVE));
  const sitePreview = await connection.findSite(siteName ?? '', toSiteViewStatus(ViewStatus.PREVIEW));

  // The cached page JSON may carry an old theme: render with the site's current one, like the specials.
  const pageDataJSON = withSiteTheme(result.data!, (isLiveView ? siteLive : sitePreview)?.root);
  console.log('Current page model', pageDataJSON);

  pageDataJSON.liveHost = siteLive?.root.hostname;
  pageDataJSON.previewHost = sitePreview?.root.hostname;

  const theme: string = siteThemeOf(pageDataJSON?.siteNode);
  // A page that Neon builds (the page of an Author) is custom data: its types are on the data itself, not in `sys`
  const pageData = pageDataJSON?.model?.data as unknown as { sys?: Record<string, string>; baseType?: string; type?: string };
  const baseType = (pageData?.sys?.baseType ?? pageData?.baseType) as string;
  const type = (pageData?.sys?.type ?? pageData?.type) as string;
  console.log('Resolving page for baseType:', baseType, 'type:', type, 'theme:', theme);

  // Content block html is rendered on its own, without the editor toolbar
  if (baseType === 'contentblock' && (path ?? '').endsWith('.html')) {
    return (
      <div className="root" data-theme={theme}>
        <ContentBlockPage data={pageDataJSON} />
      </div>
    );
  }

  // For article longform, use a sub-type key so themes can differentiate
  const componentKey =
    baseType === 'article' && type === 'longform'
      ? 'ArticleLongform'
      : baseType === 'article' && type === 'gallery'
        ? 'ArticleGallery'
        : baseType === 'webpage' && type === 'newsletter'
        ? 'NewsletterWebpage'
        : resolveBaseTypeKey(baseType);
  const PageComponent =
    resolvePageComponent(componentKey, theme) ??
    (componentKey === 'ArticleGallery' ? resolvePageComponent('Article', theme) : undefined) ??
    (componentKey === 'AuthorPage' ? DefaultPages.AuthorPage : undefined);

  return (
    <div className="root" data-theme={resolveRenderTheme(theme)} data-engine={isV2Theme(resolveRenderTheme(theme)) ? 'v2' : undefined}>
      <LegacyIsland enabled={isV2Theme(resolveRenderTheme(theme))}>
        <LoggedUserBar
          data={{
            ...pageDataJSON,
            editUrl: `${process.env.NEON_APP_URL}/neon/app/open/${pageDataJSON.model.data.id}`,
          }}
        />
      </LegacyIsland>
      <ViewportFrame theme={resolveRenderTheme(theme)} engine={isV2Theme(resolveRenderTheme(theme)) ? 'v2' : undefined}>
        {PageComponent ? <PageComponent data={pageDataJSON} /> : <DefaultPages.Article data={pageDataJSON} />}
      </ViewportFrame>
    </div>
  );
}

function resolveBaseTypeKey(baseType: string): string {
  const map: Record<string, string> = {
    webpage: 'WebpageColumnsLayout',
    sectionwebpage: 'SectionWebPage',
    homewebpage: 'HomeWebPage',
    section: 'DefaultSection',
    site: 'DefaultLanding',
    liveblog: 'Liveblog',
    article: 'Article',
    author: 'AuthorPage',
  };
  return map[baseType] ?? 'Article';
}

function resolveUrl(hostname: string | null, path: string, id?: string | null) {
  const baseUrl = `${hostname}${path}`;
  return id !== undefined && id ? `${baseUrl.replace(/\/$/, '')}/${id}` : baseUrl;
}

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string[] }>;
  searchParams?: Promise<{ [key: string]: string | string[] | undefined }>;
}): Promise<Metadata> {
  await requestConnection();
  const currentHeaders = await headers();

  const hostname = currentHeaders.get('x-neon-backend-url');
  const siteName = currentHeaders.get('x-neon-site-name') ?? '';
  const viewStatus = currentHeaders.get('x-neon-view-status') as string;
  const normalizedViewStatus = normalizeViewStatus(viewStatus);
  const isLiveView = normalizedViewStatus === ViewStatus.LIVE;
  const path = currentHeaders.get('x-neon-pathname') as string;
  const slug = (await params).slug || [];
  const id = (await searchParams)?.id;
  const auth = await getAuthOptions();

  const url = resolveUrl(hostname, path, id as string);
  try {
    if (slug && slug.length === 1) {
      switch (slug[0]) {
        case 'search':
          return { title: 'Search' };
        case 'about':
          return { title: 'About' };
        case 'login':
          return { title: 'Login' };
        case 'ui':
          return { title: 'Style guide', robots: { index: false } };
      }
    }

    const result = isLiveView ? await fetchPageDataCached(url, siteName, auth) : await fetchPageDataDirect(url, auth);

    if (result.status === 200 && result.data) {
      return {
        title: `${result.data.siteData?.siteName} - ${result.data.model?.data?.title}`,
        description: result.data.model?.data?.summary,
      };
    }

    return { title: 'Error', description: 'Failed to generate metadata.' };
  } catch (error) {
    if (error && typeof error === 'object' && 'status' in error && isUnavailablePageStatus(error.status)) {
      return { title: 'Page not found' };
    }
    console.warn('Error generating metadata:', error);
    return {
      title: 'Error',
      description: 'Failed to generate metadata.',
    };
  }
}
