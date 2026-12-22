import DOMPurify from 'dompurify';
import { marked } from 'marked';

// Relative links in a skill body point at files of the plugin, not at pages of this site: drop the href
// so they are not dead links. Absolute web links and in-page anchors stay.
DOMPurify.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName === 'A') {
    const href = node.getAttribute('href') ?? '';
    if (!/^(https?:|mailto:|#)/i.test(href)) node.removeAttribute('href');
  }
});

/** Renders untrusted markdown to sanitized HTML. */
export function renderMarkdown(source: string): string {
  const html = marked.parse(source, { async: false, gfm: true });
  return DOMPurify.sanitize(html, { USE_PROFILES: { html: true } });
}
