<?xml version="1.0" encoding="utf-8"?>
<xsl:stylesheet version="1.0"
  xmlns:html="http://www.w3.org/TR/REC-html40"
  xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"
  xmlns:sitemap="http://www.sitemaps.org/schemas/sitemap/0.9"
  xmlns:xsl="http://www.w3.org/1999/XSL/Transform"
  {{- /* Without this the processor copies these declarations onto the
         result's <html> element, where they mean nothing. */}}
  exclude-result-prefixes="html image sitemap">

{{- /* doctype-system is how an XSLT 1.0 serializer is asked for a doctype at
       all; libxslt special-cases this value and emits the modern
       "<!DOCTYPE html>" rather than the legacy SYSTEM form the name
       suggests. Without it the serializer emits no doctype, which leaves
       the static companion pages -- real .html files served as text/html --
       in quirks mode. */}}
  <xsl:output method="html" encoding="UTF-8" indent="yes" doctype-system="about:legacy-compat" />

  <xsl:template match="/">
    {{- $isSerifSitemap := eq (site.Params.bodyFont | default "sans") "serif" -}}
    <html{{ with site.Language.Locale }} lang="{{ . }}"{{ end }}{{ if $isSerifSitemap }} data-body-font="serif"{{ end }}>
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="color-scheme" content="light dark" />
        <meta name="text-scale" content="scale" />
        <meta name="referrer" content="strict-origin-when-cross-origin" />
        {{- /* This page is a rendering of the sitemap, not a page of the site:
               keep it, and the static companion the build renders from this
               same stylesheet, out of the index. */}}
        <meta name="robots" content="noindex, follow" />
        <title>{{ T "sitemapPageTitle" }} — {{ site.Title }}</title>
        {{- if $isSerifSitemap -}}
        {{ partial "head/webfont-links.html" (dict "isSerif" true "needSerif" true "needSerifBold" true "needKai" false "xsl" true) }}
        {{- end }}
        {{ partial "xml-xsl-theme.html" . }}
        {{- /* Minified: the source of these styles is documented, the copy that
               reaches every reader of the sitemap does not need to be. */ -}}
        <style>{{ partial "_funcs/get-xsl-css.html" (dict "page" . "name" "sitemap" "sheets" (slice "css/xml-xsl-sitemap.css")) }}</style>
      </head>
      <body>
        <header class="site-header">
          <div class="site-header-inner">
            <a class="site-brand link-plain" href="{{ site.Home.RelPermalink }}">{{ site.Title }}</a>
            <a class="back-link link-plain" href="{{ site.Home.RelPermalink }}">{{ T "visitBlogHome" }}</a>
          </div>
        </header>

        <main class="container">
          <section class="info-card">
            <h1>
              {{- /* Namespaced for Firefox's XSLT engine, as in the feed banner. */}}
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"></polygon>
                <line x1="8" y1="2" x2="8" y2="18"></line>
                <line x1="16" y1="6" x2="16" y2="22"></line>
              </svg>
              <span>{{ T "sitemapPageTitle" }}</span>
            </h1>
            {{- /* Counts are evaluated by the browser's XSLT processor, so they are handed
                   to the translations as literal <xsl:value-of/> elements. */}}
            <p>
              {{ T "sitemapIntro" (dict "Count" `<xsl:value-of select="count(sitemap:urlset/sitemap:url)"/>`) }}
            </p>
            <div class="stats-bar" role="group" aria-label="{{ T `sitemapFilterToolbar` }}">
              <span class="filter-label">{{ T "sitemapFilterLabel" }}</span>
              <button type="button" class="stat-pill" aria-pressed="true" data-filter="post" title="{{ T `sitemapToggleType` (dict `Type` (T `contentTypePost`)) }}">
                <span><span aria-hidden="true">📝 </span>{{ T "contentTypePost" }}</span>
                <span class="stat-num"><xsl:value-of select="count(sitemap:urlset/sitemap:url[contains(sitemap:loc, '/posts/')])"/></span>
              </button>
              <button type="button" class="stat-pill" aria-pressed="true" data-filter="category" title="{{ T `sitemapToggleType` (dict `Type` (T `categories`)) }}">
                <span><span aria-hidden="true">📁 </span>{{ T "categories" }}</span>
                <span class="stat-num"><xsl:value-of select="count(sitemap:urlset/sitemap:url[contains(sitemap:loc, '/categories/')])"/></span>
              </button>
              <button type="button" class="stat-pill" aria-pressed="true" data-filter="tag" title="{{ T `sitemapToggleType` (dict `Type` (T `tags`)) }}">
                <span><span aria-hidden="true">🏷️ </span>{{ T "tags" }}</span>
                <span class="stat-num"><xsl:value-of select="count(sitemap:urlset/sitemap:url[contains(sitemap:loc, '/tags/')])"/></span>
              </button>
              <button type="button" class="stat-pill" aria-pressed="true" data-filter="page" title="{{ T `sitemapToggleType` (dict `Type` (T `contentTypePage`)) }}">
                <span><span aria-hidden="true">📄 </span>{{ T "contentTypePage" }}</span>
                <span class="stat-num"><xsl:value-of select="count(sitemap:urlset/sitemap:url[not(contains(sitemap:loc, '/posts/')) and not(contains(sitemap:loc, '/categories/')) and not(contains(sitemap:loc, '/tags/'))])"/></span>
              </button>
            </div>
          </section>

          <div class="filter-status" aria-live="polite">
            <span>{{ T "sitemapVisibleCount" (dict
                  "Visible" `<strong id="visibleCount"><xsl:value-of select="count(sitemap:urlset/sitemap:url)"/></strong>`
                  "Total" `<xsl:value-of select="count(sitemap:urlset/sitemap:url)"/>`) }}</span>
            <span class="filter-hint">{{ T "sitemapHint" }}</span>
          </div>

          <div class="table-wrapper">
            <table id="sitemapTable">
              <caption class="sr-only">{{ T "sitemapPageTitle" }}</caption>
              <thead>
                <tr>
                  <th id="thPath" scope="col" data-col="path" aria-sort="none">
                    <button type="button" class="sort-btn">
                      {{ T "sitemapColumnPath" }} <span class="sort-icon" id="iconPath" aria-hidden="true">↕</span>
                    </button>
                  </th>
                  <th id="thTime" scope="col" data-col="time" aria-sort="descending">
                    <button type="button" class="sort-btn">
                      {{ T "sitemapColumnLastModified" }} <span class="sort-icon" id="iconTime" aria-hidden="true">↓</span>
                    </button>
                  </th>
                </tr>
              </thead>
              <tbody id="sitemapTbody">
                {{- /* Newest first. A list page takes its lastmod from its newest
                       page, so one new post brings the home page and every
                       one of its terms to the same time: ties go posts,
                       pages, categories, tags, then newest post (by path)
                       or alphabetical. The order a row arrives in becomes
                       its data-order, which the script falls back on for
                       ties, so these keys are written here only. */}}
                <xsl:for-each select="sitemap:urlset/sitemap:url">
                  <xsl:sort select="sitemap:lastmod" order="descending" />
                  <xsl:sort select="number(not(contains(sitemap:loc, '/posts/'))) * (1 + number(contains(sitemap:loc, '/categories/')) + 2 * number(not(contains(sitemap:loc, '/categories/')) and contains(sitemap:loc, '/tags/')))" data-type="number" />
                  <xsl:sort select="substring(sitemap:loc, 1, contains(sitemap:loc, '/posts/') * string-length(sitemap:loc))" order="descending" />
                  <xsl:sort select="sitemap:loc" />
                  <xsl:variable name="itemType">
                    <xsl:choose>
                      <xsl:when test="contains(sitemap:loc, '/posts/')">post</xsl:when>
                      <xsl:when test="contains(sitemap:loc, '/categories/')">category</xsl:when>
                      <xsl:when test="contains(sitemap:loc, '/tags/')">tag</xsl:when>
                      <xsl:otherwise>page</xsl:otherwise>
                    </xsl:choose>
                  </xsl:variable>

                  <xsl:variable name="itemPath">
                    <xsl:choose>
                      <xsl:when test="contains(substring-after(sitemap:loc, '://'), '/')">
                        <xsl:text>/</xsl:text>
                        <xsl:value-of select="substring-after(substring-after(sitemap:loc, '://'), '/')" />
                      </xsl:when>
                      <xsl:otherwise>/</xsl:otherwise>
                    </xsl:choose>
                  </xsl:variable>

                  <tr data-type="{$itemType}" data-path="{$itemPath}" data-time="{sitemap:lastmod}" data-order="{position()}">
                    <td>
                      <xsl:choose>
                        <xsl:when test="$itemType = 'post'">
                          <button type="button" class="type-badge" data-filter-type="post" title="{{ T `sitemapOnlyType` (dict `Type` (T `contentTypePost`)) }}">{{ T "contentTypePost" }}</button>
                        </xsl:when>
                        <xsl:when test="$itemType = 'category'">
                          <button type="button" class="type-badge" data-filter-type="category" title="{{ T `sitemapOnlyType` (dict `Type` (T `categories`)) }}">{{ T "categories" }}</button>
                        </xsl:when>
                        <xsl:when test="$itemType = 'tag'">
                          <button type="button" class="type-badge" data-filter-type="tag" title="{{ T `sitemapOnlyType` (dict `Type` (T `tags`)) }}">{{ T "tags" }}</button>
                        </xsl:when>
                        <xsl:otherwise>
                          <button type="button" class="type-badge" data-filter-type="page" title="{{ T `sitemapOnlyType` (dict `Type` (T `contentTypePage`)) }}">{{ T "contentTypePage" }}</button>
                        </xsl:otherwise>
                      </xsl:choose>

                      <a class="link-plain">
                        <xsl:attribute name="href">
                          <xsl:value-of select="sitemap:loc" />
                        </xsl:attribute>
                        <span class="path-text">
                          <xsl:value-of select="$itemPath" />
                        </span>
                      </a>
                    </td>
                    <td class="time-col">
                      <time datetime="{sitemap:lastmod}" data-utc="{sitemap:lastmod}">
                        <xsl:value-of select="substring(sitemap:lastmod, 1, 10)" />
                        <xsl:if test="string-length(sitemap:lastmod) &gt;= 16">
                          <xsl:text> </xsl:text>
                          <xsl:value-of select="substring(sitemap:lastmod, 12, 5)" />
                        </xsl:if>
                        <xsl:if test="substring(sitemap:lastmod, string-length(sitemap:lastmod)) = 'Z'">
                          <xsl:text> UTC</xsl:text>
                        </xsl:if>
                      </time>
                    </td>
                  </tr>
                </xsl:for-each>
                <tr id="emptyRow" class="is-hidden">
                  <td colspan="2" class="empty-state">
                    {{ T "sitemapAllHidden" }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </main>

        <footer class="page-footer">
          <p>© {{ now.Format "2006" }} {{ site.Title }}.</p>
        </footer>

        {{- /* Minified, and wrapped in CDATA because the stylesheet is XML. */ -}}
        <script><![CDATA[{{ (slice (resources.Get "js/xml-xsl-time.js") (resources.Get "js/xml-xsl-sitemap.js") | resources.Concat "js/xml-xsl-sitemap.bundle.js" | resources.Minify).Content }}]]></script>
      </body>
    </html>
  </xsl:template>
</xsl:stylesheet>
