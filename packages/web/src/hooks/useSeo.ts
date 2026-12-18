import { useEffect } from 'react';

/**
 * Per-page SEO hook: sets document title, meta description, robots directive,
 * canonical URL, Open Graph, Twitter Card, and JSON-LD structured data.
 * Restores the original values on unmount so client-side navigation stays clean.
 *
 * Title best practice: pass a descriptive, keyword-rich title already suffixed
 * with the brand, e.g. "REST API Reference | Guard Mail". The hook does NOT
 * auto-append the brand so callers keep full control of title length
 * (Google truncates titles around ~60 characters).
 *
 * Pass `path` as the URL path (e.g. "/docs/prompt-injection-dangers") so the
 * canonical/OG URLs resolve to the production origin.
 *
 * Use `noindex: true` for transactional pages with no unique indexable value
 * (password reset, email verification, etc.) so they don't dilute search
 * results.
 *
 * Use `type: 'article'` for editorial / help-article pages (emits Article
 * schema + supports `publishedTime`). The default `'webpage'` emits a
 * WebPage schema suitable for landing, docs-index, legal and auth pages.
 */
export interface SeoOptions {
  title: string;
  description: string;
  path: string;
  /** Hide the page from search engines (default: false). */
  noindex?: boolean;
  /** Structured-data type: 'article' for help articles, 'webpage' otherwise. */
  type?: 'article' | 'webpage';
  /** Optional article metadata for JSON-LD (only when type === 'article'). */
  publishedTime?: string;
  author?: string;
}

const ORIGIN = 'https://aiguard.email';
const SITE_NAME = 'AI Guard Mail';

function upsertMeta(attr: 'name' | 'property', key: string, content: string): () => void {
  const selector = `meta[${attr}="${key}"]`;
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  const existed = !!el;
  const prev = el?.getAttribute('content') ?? '';
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
  return () => {
    if (!existed) el?.remove();
    else if (el) el.setAttribute('content', prev);
  };
}

function upsertLink(rel: string, href: string): () => void {
  let el = document.head.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
  const existed = !!el;
  const prev = el?.getAttribute('href') ?? '';
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
  return () => {
    if (!existed) el?.remove();
    else if (el) el.setAttribute('href', prev);
  };
}

const JSONLD_ID = 'guardmail-page-jsonld';

function upsertJsonLd(scriptContent: string): () => void {
  let el = document.getElementById(JSONLD_ID) as HTMLScriptElement | null;
  const prev = el?.textContent ?? '';
  if (!el) {
    el = document.createElement('script');
    el.id = JSONLD_ID;
    el.type = 'application/ld+json';
    document.head.appendChild(el);
  }
  el.textContent = scriptContent;
  return () => {
    if (!prev) el?.remove();
    else if (el) el.textContent = prev;
  };
}

export function useSeo(opts: SeoOptions): void {
  const { title, description, path, noindex = false, type = 'webpage', publishedTime, author } = opts;
  const url = `${ORIGIN}${path}`;
  const robots = noindex ? 'noindex, nofollow' : 'index, follow';
  const ogType = type === 'article' ? 'article' : 'website';

  useEffect(() => {
    const prevTitle = document.title;
    document.title = title;

    const cleanups: (() => void)[] = [
      upsertMeta('name', 'description', description),
      upsertMeta('name', 'robots', robots),
      upsertLink('canonical', url),
      upsertMeta('property', 'og:title', title),
      upsertMeta('property', 'og:description', description),
      upsertMeta('property', 'og:url', url),
      upsertMeta('property', 'og:type', ogType),
      upsertMeta('property', 'og:site_name', SITE_NAME),
      upsertMeta('name', 'twitter:card', 'summary'),
      upsertMeta('name', 'twitter:title', title),
      upsertMeta('name', 'twitter:description', description),
    ];

    if (type === 'article' && publishedTime) {
      cleanups.push(upsertMeta('property', 'article:published_time', publishedTime));
    }

    const jsonLd =
      type === 'article'
        ? {
            '@context': 'https://schema.org',
            '@type': 'Article',
            headline: title,
            description,
            url,
            mainEntityOfPage: { '@type': 'WebPage', '@id': url },
            author: { '@type': 'Organization', name: author ?? SITE_NAME },
            publisher: { '@type': 'Organization', name: SITE_NAME, url: ORIGIN },
            ...(publishedTime ? { datePublished: publishedTime } : {}),
          }
        : {
            '@context': 'https://schema.org',
            '@type': 'WebPage',
            name: title,
            description,
            url,
            isPartOf: { '@type': 'WebSite', name: SITE_NAME, url: ORIGIN },
          };
    cleanups.push(upsertJsonLd(JSON.stringify(jsonLd)));

    return () => {
      document.title = prevTitle;
      cleanups.reverse().forEach((fn) => fn());
    };
  }, [title, description, url, robots, ogType, type, publishedTime, author]);
}
