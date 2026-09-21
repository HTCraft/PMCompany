import { marked } from 'marked';
import DOMPurify from 'dompurify';

// Настройки marked
marked.setOptions({
  gfm: true,         // GitHub Flavored Markdown (таблицы, зачёркивания и т.д.)
  breaks: true,      // перевод строки = <br>
  headerIds: false,  // не генерировать id для заголовков (устарело, но безопасно)
  mangle: false,     // не обфусцировать email-адреса
});

/**
 * Преобразует Markdown в безопасный HTML.
 * Санитизация обязательна — DOMPurify убирает <script>, on* атрибуты и т.д.
 */
export function renderMarkdown(markdown) {
  if (!markdown) return '';
  const rawHtml = marked.parse(String(markdown));
  return DOMPurify.sanitize(rawHtml, {
    ALLOWED_TAGS: [
      'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
      'p', 'br', 'hr',
      'strong', 'em', 'del', 'code', 'pre', 'blockquote',
      'ul', 'ol', 'li',
      'a', 'img',
      'table', 'thead', 'tbody', 'tr', 'th', 'td',
    ],
    ALLOWED_ATTR: ['href', 'title', 'alt', 'src', 'class'],
    ALLOWED_URI_REGEXP: /^(?:https?|mailto|tel):/i,
  });
}