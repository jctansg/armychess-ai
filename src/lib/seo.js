/*
  One place that turns a language into everything <head> needs: localized
  title and description, canonical + hreflang, Open Graph, Twitter and
  JSON-LD. Titles and descriptions come from META in i18n.js.
*/
import { SITE } from '../content.js';
import { META } from './i18n.js';
import { LANGS, localeOf } from './locales.js';

const KEYWORDS = "armychess ai, armychess, luzhanqi, junqi, 军棋, chinese army chess, AI board game, BYOK AI, hidden ranks";
const IMAGE_ALT = "ArmyChess AI — a Luzhanqi board in the browser, with a built-in engine or your own AI endpoint as the opponent";

/** Absolute URL on the deployed site for an app-relative path. */
export function absoluteUrl(path = '/') {
  const clean = String(path).replace(/^\/+/, '');
  return clean ? `${SITE.url}/${clean}` : `${SITE.url}/`;
}

function localizedUrl(lang) {
  const locale = localeOf(lang);
  return absoluteUrl(locale.prefix ? `/${locale.prefix}/` : '/');
}

export function buildSeo(lang) {
  const locale = localeOf(lang);
  const meta = META[lang] || META.en;
  const title = meta.title;
  const description = meta.desc;
  const socialDescription = description;
  const twitterDescription = description;
  const canonical = localizedUrl(lang);

  const alternates = [
    ...LANGS.map((l) => ({ hreflang: l.hreflang, href: localizedUrl(l.code) })),
    { hreflang: 'x-default', href: localizedUrl('en') },
  ];

  const image = {
    url: absoluteUrl('/og-image.png'),
    width: 1200,
    height: 630,
    type: 'image/png',
    alt: IMAGE_ALT,
  };

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    url: canonical,
    inLanguage: locale.hreflang,
    name: SITE.name,
    alternateName: "Luzhanqi · Junqi",
    description: meta.jsonDesc || description,
    applicationCategory: "GameApplication",
    operatingSystem: 'Any',
    browserRequirements: 'Requires JavaScript',
    isAccessibleForFree: true,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    featureList: [
      "Complete Luzhanqi rules with hidden ranks, railways, camps and headquarters",
      "Built-in engine — no setup needed",
      "Optional AI opponent via your own OpenAI-compatible endpoint",
      "Every AI move validated against the legal move list",
      "Twelve languages with a per-language page and selector",
      "Private by default — the page has no backend and no tracking"
    ],
  };

  return {
    lang,
    htmlLang: locale.htmlLang,
    dir: locale.dir,
    title,
    description,
    keywords: KEYWORDS,
    author: SITE.author,
    robots: 'index, follow',
    canonical,
    alternates,
    siteName: SITE.author,
    ogLocale: locale.ogLocale,
    ogLocaleAlternates: LANGS.map((l) => l.ogLocale),
    ogDescription: socialDescription,
    twitterDescription,
    image,
    jsonLd,
  };
}
