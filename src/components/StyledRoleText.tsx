import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle } from 'lucide-react';

const ALLOWED_TAGS = new Set([
  'span',
  'b',
  'strong',
  'i',
  'em',
  'u',
  's',
  'small',
  'sup',
  'sub',
  'font',
]);

const DROPPED_TAGS = new Set([
  'script',
  'style',
  'iframe',
  'object',
  'embed',
  'svg',
  'math',
  'template',
  'link',
  'meta',
  'form',
  'img',
  'video',
  'audio',
  'source',
  'picture',
  'input',
  'textarea',
  'button',
  'select',
  'base',
  'head',
  'title',
  'noscript',
]);

const ALLOWED_CLASSES = new Set([
  'role-fx-glow',
  'role-fx-shine',
  'role-fx-fire',
  'role-fx-rainbow',
  'role-fx-pulse',
]);

const UNSAFE_CSS_BASE_PATTERN =
  /image\s*\(|image-set\s*\(|expression\s*\(|var\s*\(|behavior\s*:|-moz-binding|@import|javascript\s*:|vbscript\s*:|data\s*:|\\|\/\*|\*\//i;

const UNSAFE_CSS_PATTERN =
  /url\s*\(|image\s*\(|image-set\s*\(|expression\s*\(|var\s*\(|behavior\s*:|-moz-binding|@import|javascript\s*:|vbscript\s*:|data\s*:|\\|\/\*|\*\//i;

const SAFE_COLOR_PATTERN =
  /^(#[0-9a-f]{3,8}|(rgb|rgba|hsl|hsla)\(\s*[0-9.,%\s/]+\)|[a-z]{3,24})$/i;

const SAFE_GRADIENT_PATTERN =
  /^(repeating-)?(linear|radial)-gradient\(\s*[#a-z0-9.,%\s()-]+\)$/i;

const SAFE_FILTER_PATTERN =
  /^((drop-shadow|brightness|contrast|saturate)\(\s*[#a-z0-9.,%\s-]+\)\s*)+$/i;

const SAFE_BG_REPEAT_PATTERN =
  /^(repeat|repeat-x|repeat-y|no-repeat|space|round)(\s+(repeat|no-repeat|space|round))?$/i;

const SAFE_BG_POSITION_PATTERN =
  /^(left|center|right|top|bottom|0|-?\d{1,3}(\.\d{1,2})?(px|em|rem|%))(\s+(left|center|right|top|bottom|0|-?\d{1,3}(\.\d{1,2})?(px|em|rem|%)))?$/i;

const SAFE_BG_SIZE_PATTERN =
  /^(auto|cover|contain|0|\d{1,3}(\.\d{1,2})?(px|em|rem|%))(\s+(auto|0|\d{1,3}(\.\d{1,2})?(px|em|rem|%)))?$/i;

const SAFE_BG_SHORTHAND_KEYWORDS = new Set([
  'transparent',
  'repeat',
  'repeat-x',
  'repeat-y',
  'no-repeat',
  'space',
  'round',
  'left',
  'center',
  'right',
  'top',
  'bottom',
  'cover',
  'contain',
  'auto',
  'scroll',
  'local',
]);

const SAFE_BG_LENGTH_TOKEN = /^(0|-?\d{1,3}(\.\d{1,2})?(px|em|rem|%))$/i;
const SAFE_SHADOW_PATTERN = /^[#a-z0-9.,%\s()-]{1,220}$/i;
const SAFE_LENGTH_PATTERN = /^(0|-?\d{1,3}(\.\d{1,2})?(px|em|rem|%))$/i;
const SAFE_BORDER_PATTERN = /^[#a-z0-9.,%\s()-]{1,80}$/i;
const SAFE_PADDING_PATTERN = /^(\d{1,2}(px|em|rem)(\s+\d{1,2}(px|em|rem)){0,3})$/i;

const PLACEHOLDER_REGEX = /(\{name\}|\{nom\}|\{username\}|%s)/gi;
const HAS_PLACEHOLDER_REGEX = /(\{name\}|\{nom\}|\{username\}|%s)/i;

type ImageProbeStatus = 'loading' | 'ok' | 'broken';

const imageStatusCache = new Map<string, ImageProbeStatus>();
const imageStatusListeners = new Set<() => void>();

function notifyImageListeners() {
  imageStatusListeners.forEach((listener) => listener());
}

function isImgurDeletedPlaceholder(url: string, width: number, height: number): boolean {
  try {
    const hostname = new URL(url).hostname.toLowerCase();
    if (hostname === 'i.imgur.com' || hostname.endsWith('.imgur.com')) {
      // Imgur serves HTTP 200 PNG "The image you are requesting does not exist"
      // with legacy 161x81 or modern 336x478 dimensions.
      return (width === 161 && height === 81) || (width === 336 && height === 478);
    }
  } catch {
    return false;
  }
  return false;
}

function probeBackgroundImageUrl(url: string) {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return;
  if (imageStatusCache.has(url)) return;

  imageStatusCache.set(url, 'loading');
  const img = new Image();
  img.referrerPolicy = 'no-referrer';

  img.onload = () => {
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    const nextStatus: ImageProbeStatus =
      w === 0 || h === 0 || isImgurDeletedPlaceholder(url, w, h) ? 'broken' : 'ok';
    imageStatusCache.set(url, nextStatus);
    notifyImageListeners();
  };

  img.onerror = () => {
    imageStatusCache.set(url, 'broken');
    notifyImageListeners();
  };

  img.src = url;
}

function isPrivateHostname(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    h === 'localhost' ||
    h === '0.0.0.0' ||
    h === '::1' ||
    h.endsWith('.local') ||
    h.endsWith('.internal')
  ) {
    return true;
  }
  const ipv4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
  }
  return false;
}

function parseSafeHttpUrl(rawInner: string): string | null {
  let inner = rawInner.trim();
  if (
    (inner.startsWith('"') && inner.endsWith('"')) ||
    (inner.startsWith("'") && inner.endsWith("'"))
  ) {
    inner = inner.slice(1, -1).trim();
  }
  if (!inner || inner.length > 400) return null;
  if (/["'()\\;\s<>]/.test(inner)) return null;
  if (/^\/assets\/[a-z0-9._-]+\.(gif|png|webp)$/i.test(inner) && !inner.includes('..')) {
    return inner;
  }
  try {
    const parsed = new URL(inner);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (isPrivateHostname(parsed.hostname)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

function isSafeBackgroundShorthandToken(token: string): boolean {
  if (/^__URL_\d+__$/.test(token)) return true;
  if (token === '/') return true;
  const lower = token.toLowerCase();
  if (SAFE_BG_SHORTHAND_KEYWORDS.has(lower)) return true;
  if (SAFE_BG_LENGTH_TOKEN.test(lower)) return true;
  return false;
}

/**
 * Only allows transparent image/GIF url(...) layers (no solid colors or gradients),
 * and requires every referenced URL to have finished loading cleanly via the probe map.
 */
function sanitizeBackgroundValue(
  rawValue: string,
  allowedLoadedUrls?: Set<string>,
  allowTextGradient = false
): string | null {
  const value = rawValue.trim();
  if (!value || value.length > 460) return null;
  if (UNSAFE_CSS_BASE_PATTERN.test(value)) return null;

  const openCount = (value.match(/url\s*\(/gi) || []).length;
  if (openCount === 0) {
    return allowTextGradient && SAFE_GRADIENT_PATTERN.test(value) ? value : null;
  }
  if (openCount > 2) return null;

  let matchedCount = 0;
  let invalidUrl = false;
  const extractedUrls: string[] = [];

  const stripped = value.replace(/url\s*\(([^)]*)\)/gi, (_match, inner: string) => {
    matchedCount += 1;
    const safeUrl = parseSafeHttpUrl(inner);
    if (!safeUrl) {
      invalidUrl = true;
      return '';
    }
    const token = `__URL_${extractedUrls.length}__`;
    extractedUrls.push(safeUrl);
    return ` ${token} `;
  });

  if (invalidUrl || matchedCount !== openCount || /url\s*\(/i.test(stripped)) {
    return null;
  }

  // Validate every token in every comma-separated layer to prevent solid colors or gradients
  const layers = stripped.split(',');
  if (layers.length === 0 || layers.length > 2) return null;

  const normalizedLayers: string[] = [];
  for (const layer of layers) {
    const tokens = layer
      .replace(/\//g, ' / ')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    if (tokens.length === 0) return null;
    if (!tokens.every(isSafeBackgroundShorthandToken)) return null;
    if (!tokens.some((t) => /^__URL_\d+__$/.test(t))) return null;
    normalizedLayers.push(tokens.join(' ').replace(/\s*\/\s*/g, ' / '));
  }

  if (allowedLoadedUrls && !extractedUrls.every((u) => allowedLoadedUrls.has(u))) {
    return null;
  }

  let rebuilt = normalizedLayers.join(', ');
  extractedUrls.forEach((safeUrl, idx) => {
    rebuilt = rebuilt.replace(`__URL_${idx}__`, `url("${safeUrl}")`);
  });
  return rebuilt;
}

function normalizeForumHtml(template: string): string {
  const trimmed = template.trim();
  const clippedClosed = /^<(span|b|strong|i|em|u|s|font)\s+style=(["'])([^<>]+)<\/\1>$/i.exec(
    trimmed
  );
  if (clippedClosed) {
    const tag = clippedClosed[1];
    const body = clippedClosed[3]
      .trim()
      .replace(/^["']|["']$/g, '')
      .replace(/url\(\s*["']([^"'()]+)["']\s*\)/gi, 'url($1)');
    return `<${tag} style="${body}">{name}</${tag}>`;
  }

  const clippedOpen = /^<(span|b|strong|i|em|u|s|font)\s+style=(["'])([^<>]+)$/i.exec(trimmed);
  if (clippedOpen) {
    const tag = clippedOpen[1];
    const body = clippedOpen[3]
      .trim()
      .replace(/^["']|["']$/g, '')
      .replace(/url\(\s*["']([^"'()]+)["']\s*\)/gi, 'url($1)');
    return `<${tag} style="${body}">{name}</${tag}>`;
  }

  return trimmed;
}

function extractSafeBackgroundUrls(rawTemplate: string): string[] {
  const trimmed = rawTemplate.trim();
  if (!trimmed) return [];
  const normalized = normalizeForumHtml(trimmed);
  const found: string[] = [];
  const seen = new Set<string>();
  const regex = /url\s*\(([^)]*)\)/gi;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(normalized)) !== null && found.length < 4) {
    const safeUrl = parseSafeHttpUrl(match[1]);
    if (safeUrl && !seen.has(safeUrl)) {
      seen.add(safeUrl);
      found.push(safeUrl);
    }
  }
  return found;
}

function useBackgroundUrlStatuses(urls: string[]): Record<string, ImageProbeStatus> {
  const urlsKey = urls.join('\n');
  const [, setVersion] = useState(0);

  const allSettled =
    urls.length === 0 ||
    urls.every((url) => {
      const s = imageStatusCache.get(url);
      return s === 'ok' || s === 'broken';
    });

  useEffect(() => {
    if (urls.length === 0 || allSettled) return;

    const handleUpdate = () => setVersion((v) => v + 1);
    imageStatusListeners.add(handleUpdate);
    urls.forEach((url) => probeBackgroundImageUrl(url));

    return () => {
      imageStatusListeners.delete(handleUpdate);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlsKey, allSettled]);

  const statuses: Record<string, ImageProbeStatus> = {};
  for (const url of urls) {
    statuses[url] = imageStatusCache.get(url) ?? 'loading';
  }
  return statuses;
}

function sanitizeCssValue(
  prop: string,
  rawValue: string,
  allowedLoadedUrls?: Set<string>,
  allowTextGradient = false
): string | null {
  const value = rawValue.trim();
  if (!value || value.length > 460) return null;

  if (prop === 'background' || prop === 'background-image') {
    return sanitizeBackgroundValue(value, allowedLoadedUrls, allowTextGradient);
  }

  if (UNSAFE_CSS_PATTERN.test(value)) return null;

  switch (prop) {
    case 'color':
    case 'text-decoration-color':
      return SAFE_COLOR_PATTERN.test(value) ? value : null;
    case '-webkit-text-fill-color':
      return allowTextGradient && SAFE_COLOR_PATTERN.test(value) ? value : null;
    case 'background-clip':
    case '-webkit-background-clip':
      return value.toLowerCase() === 'text' ? 'text' : null;
    case 'background-repeat':
      return SAFE_BG_REPEAT_PATTERN.test(value) ? value.toLowerCase() : null;
    case 'background-position':
      return SAFE_BG_POSITION_PATTERN.test(value) ? value.toLowerCase() : null;
    case 'background-size':
      return SAFE_BG_SIZE_PATTERN.test(value) ? value.toLowerCase() : null;
    case 'text-shadow':
      return SAFE_SHADOW_PATTERN.test(value) ? value : null;
    case 'filter':
      return SAFE_FILTER_PATTERN.test(value) ? value : null;
    case 'font-weight':
      return /^(normal|bold|bolder|lighter|[1-9]00)$/.test(value.toLowerCase())
        ? value.toLowerCase()
        : null;
    case 'font-style':
      return ['normal', 'italic', 'oblique'].includes(value.toLowerCase())
        ? value.toLowerCase()
        : null;
    case 'text-decoration':
    case 'text-decoration-line':
      return /^(none|underline|overline|line-through)(\s+(solid|double|dotted|dashed|wavy))?$/i.test(
        value
      )
        ? value.toLowerCase()
        : null;
    case 'text-decoration-style':
      return ['solid', 'double', 'dotted', 'dashed', 'wavy'].includes(value.toLowerCase())
        ? value.toLowerCase()
        : null;
    case 'text-transform':
      return ['none', 'uppercase', 'lowercase', 'capitalize'].includes(value.toLowerCase())
        ? value.toLowerCase()
        : null;
    case 'font-variant':
      return ['normal', 'small-caps'].includes(value.toLowerCase()) ? value.toLowerCase() : null;
    case 'letter-spacing':
      return SAFE_LENGTH_PATTERN.test(value) ? value : null;
    case 'opacity': {
      const n = Number(value);
      return Number.isFinite(n) && n >= 0.1 && n <= 1 ? String(n) : null;
    }
    case 'border':
    case 'border-bottom':
      return SAFE_BORDER_PATTERN.test(value) ? value : null;
    case 'border-radius':
      return SAFE_LENGTH_PATTERN.test(value) ? value : null;
    case 'padding':
      return SAFE_PADDING_PATTERN.test(value) ? value : null;
    default:
      // Omit background-color so opaque rectangles are never painted behind names.
      return null;
  }
}

function parseSafeInlineStyle(
  rawStyle: string,
  allowedLoadedUrls?: Set<string>
): React.CSSProperties {
  const result: Record<string, string> = {};
  const declarations = rawStyle.split(';');
  const hasTextClip = declarations.some((decl) => {
    const colonIdx = decl.indexOf(':');
    if (colonIdx === -1) return false;
    const p = decl.slice(0, colonIdx).trim().toLowerCase();
    const v = decl.slice(colonIdx + 1).trim().toLowerCase();
    return (p === 'background-clip' || p === '-webkit-background-clip') && v === 'text';
  });
  let hasBackgroundImageUrl = false;

  for (const decl of declarations) {
    const colonIdx = decl.indexOf(':');
    if (colonIdx === -1) continue;
    const prop = decl.slice(0, colonIdx).trim().toLowerCase();
    const rawVal = decl.slice(colonIdx + 1).trim();
    const safeVal = sanitizeCssValue(prop, rawVal, allowedLoadedUrls, hasTextClip);
    if (!safeVal) continue;

    if ((prop === 'background' || prop === 'background-image') && /url\s*\(/i.test(safeVal)) {
      hasBackgroundImageUrl = true;
    }
    if (prop === '-webkit-background-clip') {
      result.WebkitBackgroundClip = safeVal;
    } else if (prop === '-webkit-text-fill-color') {
      result.WebkitTextFillColor = safeVal;
    } else {
      const camel = prop.replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase());
      result[camel] = safeVal;
    }
  }

  if (hasBackgroundImageUrl) {
    result.backgroundColor = 'transparent';
    result.display = 'inline-block';
  }

  return result as React.CSSProperties;
}

function sanitizeClasses(rawClass: string): string | undefined {
  const kept = rawClass
    .split(/\s+/)
    .map((c) => c.trim())
    .filter((c) => ALLOWED_CLASSES.has(c));
  return kept.length > 0 ? kept.join(' ') : undefined;
}

type CompiledTemplateNode =
  | { kind: 'text'; text: string }
  | { kind: 'placeholder' }
  | { kind: 'fragment'; children: CompiledTemplateNode[] }
  | {
      kind: 'element';
      tag: string;
      className?: string;
      style?: React.CSSProperties;
      children: CompiledTemplateNode[];
      appendText: boolean;
    };

interface CompiledRoleTemplate {
  nodes: CompiledTemplateNode[];
  hasText: boolean;
}

const MAX_COMPILED_TEMPLATE_CACHE = 400;
const compiledTemplateCache = new Map<string, CompiledRoleTemplate>();
let sharedDomParser: DOMParser | null = null;

function getSharedDomParser(): DOMParser | null {
  if (typeof DOMParser === 'undefined') return null;
  if (!sharedDomParser) {
    sharedDomParser = new DOMParser();
  }
  return sharedDomParser;
}

function compileTemplateTextParts(
  rawText: string,
  hasPlaceholder: boolean,
  tracker: { inserted: boolean }
): CompiledTemplateNode[] {
  if (!rawText) return [];
  if (!hasPlaceholder || !HAS_PLACEHOLDER_REGEX.test(rawText)) {
    return [{ kind: 'text', text: rawText }];
  }
  tracker.inserted = true;
  const parts = rawText.split(PLACEHOLDER_REGEX);
  const out: CompiledTemplateNode[] = [];
  for (let idx = 0; idx < parts.length; idx += 1) {
    const part = parts[idx];
    if (
      idx % 2 === 1 &&
      (part.toLowerCase() === '{name}' ||
        part.toLowerCase() === '{nom}' ||
        part.toLowerCase() === '{username}' ||
        part.toLowerCase() === '%s')
    ) {
      out.push({ kind: 'placeholder' });
    } else if (part) {
      out.push({ kind: 'text', text: part });
    }
  }
  return out;
}

function compileSafeNode(
  node: ChildNode,
  hasPlaceholder: boolean,
  tracker: { inserted: boolean },
  allowedLoadedUrls: Set<string>,
  depth: number
): CompiledTemplateNode[] {
  if (depth > 8) return [];

  if (node.nodeType === Node.TEXT_NODE) {
    return compileTemplateTextParts(node.textContent ?? '', hasPlaceholder, tracker);
  }

  if (node.nodeType !== Node.ELEMENT_NODE) {
    return [];
  }

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();

  if (DROPPED_TAGS.has(tag)) {
    return [];
  }

  const children: CompiledTemplateNode[] = [];
  el.childNodes.forEach((child) => {
    const compiledChildren = compileSafeNode(
      child,
      hasPlaceholder,
      tracker,
      allowedLoadedUrls,
      depth + 1
    );
    if (compiledChildren.length > 0) {
      children.push(...compiledChildren);
    }
  });

  if (!ALLOWED_TAGS.has(tag)) {
    return children.length > 0 ? [{ kind: 'fragment', children }] : [];
  }

  const outputTag = tag === 'font' ? 'span' : tag;
  const rawStyle = el.getAttribute('style') || '';
  const styleObj = rawStyle ? parseSafeInlineStyle(rawStyle, allowedLoadedUrls) : {};

  if (tag === 'font') {
    const fontColor = el.getAttribute('color');
    if (fontColor) {
      const safeColor = sanitizeCssValue('color', fontColor);
      if (safeColor) {
        styleObj.color = safeColor;
      }
    }
  }

  const className = sanitizeClasses(el.getAttribute('class') || '');
  const hasStyle = Object.keys(styleObj).length > 0;
  let appendText = false;
  if (!hasPlaceholder && !tracker.inserted) {
    tracker.inserted = true;
    appendText = true;
  }

  return [
    {
      kind: 'element',
      tag: outputTag,
      className,
      style: hasStyle ? styleObj : undefined,
      children,
      appendText,
    },
  ];
}

function getCompiledRoleTemplate(
  rawTemplate: string,
  allowedLoadedUrls: Set<string>
): CompiledRoleTemplate | null {
  const loadedKey = Array.from(allowedLoadedUrls).sort().join('|');
  const cacheKey = `${rawTemplate}::${loadedKey}`;
  const cached = compiledTemplateCache.get(cacheKey);
  if (cached) return cached;

  const parser = getSharedDomParser();
  if (!parser) return null;

  const template = normalizeForumHtml(rawTemplate);
  try {
    const doc = parser.parseFromString(template, 'text/html');
    const body = doc.body;
    if (!body || body.childNodes.length === 0) {
      return null;
    }

    const hasPlaceholder = HAS_PLACEHOLDER_REGEX.test(template);
    const tracker = { inserted: false };
    const nodes: CompiledTemplateNode[] = [];
    body.childNodes.forEach((child) => {
      const compiled = compileSafeNode(child, hasPlaceholder, tracker, allowedLoadedUrls, 0);
      if (compiled.length > 0) {
        nodes.push(...compiled);
      }
    });

    const result: CompiledRoleTemplate = {
      nodes,
      hasText: nodes.length > 0 && tracker.inserted,
    };
    if (compiledTemplateCache.size >= MAX_COMPILED_TEMPLATE_CACHE) {
      const oldestKey = compiledTemplateCache.keys().next().value;
      if (oldestKey) compiledTemplateCache.delete(oldestKey);
    }
    compiledTemplateCache.set(cacheKey, result);
    return result;
  } catch {
    return null;
  }
}

function renderCompiledNodes(
  nodes: CompiledTemplateNode[],
  displayText: string,
  keyPrefix: string
): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  for (let idx = 0; idx < nodes.length; idx += 1) {
    const node = nodes[idx];
    const key = `${keyPrefix}-${idx}`;
    if (node.kind === 'text') {
      out.push(node.text);
    } else if (node.kind === 'placeholder') {
      out.push(<React.Fragment key={key}>{displayText}</React.Fragment>);
    } else if (node.kind === 'fragment') {
      out.push(
        <React.Fragment key={key}>
          {renderCompiledNodes(node.children, displayText, key)}
        </React.Fragment>
      );
    } else {
      const props: Record<string, unknown> = { key };
      if (node.className) props.className = node.className;
      if (node.style) props.style = node.style;
      const renderedChildren = renderCompiledNodes(node.children, displayText, key);
      if (node.appendText) {
        renderedChildren.push(displayText);
      }
      out.push(React.createElement(node.tag, props, ...renderedChildren));
    }
  }
  return out;
}

export function getRoleTextColor(_color?: string | null): string {
  return 'text-white';
}

interface StyledRoleTextProps {
  text: string;
  html?: string | null;
  className?: string;
}

export const StyledRoleText = React.memo(function StyledRoleText({
  text,
  html,
  className,
}: StyledRoleTextProps) {
  const rawTemplate = typeof html === 'string' ? html.trim() : '';
  const backgroundUrls = useMemo(() => extractSafeBackgroundUrls(rawTemplate), [rawTemplate]);
  const urlStatuses = useBackgroundUrlStatuses(backgroundUrls);
  const allowedLoadedUrls = useMemo(() => {
    const ok = new Set<string>();
    for (const url of backgroundUrls) {
      if (urlStatuses[url] === 'ok') {
        ok.add(url);
      }
    }
    return ok;
  }, [backgroundUrls, urlStatuses]);

  const compiled = useMemo(() => {
    if (!rawTemplate) return null;
    return getCompiledRoleTemplate(rawTemplate, allowedLoadedUrls);
  }, [rawTemplate, allowedLoadedUrls]);

  if (!compiled || !compiled.hasText) {
    return className ? <span className={className}>{text}</span> : <>{text}</>;
  }

  return (
    <span className={className}>
      {renderCompiledNodes(compiled.nodes, text, 'rt')}
    </span>
  );
});

interface RoleHtmlStyleEditorProps {
  value: string;
  onChange: (next: string) => void;
  rolePreviewName: string;
  roleColor?: string;
  memberPreviewName?: string;
}

export function RoleHtmlStyleEditor({
  value,
  onChange,
  rolePreviewName,
  roleColor,
  memberPreviewName = 'Ruben',
}: RoleHtmlStyleEditorProps) {
  const backgroundUrls = useMemo(() => extractSafeBackgroundUrls(value), [value]);
  const urlStatuses = useBackgroundUrlStatuses(backgroundUrls);
  const brokenUrls = backgroundUrls.filter((url) => urlStatuses[url] === 'broken');

  return (
    <div className="rounded-xl border border-[#1f1f26] bg-[#050507] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <label className="block text-xs font-semibold text-white">
            Style HTML du groupe &amp; des membres (style forum)
          </label>
          <p className="text-[11px] text-[#a1a1aa]">
            Définissez la couleur (ex. <code className="font-mono text-neutral-300">color: #f59e0b;</code>) et les effets (glow, <code className="font-mono text-neutral-300">text-shadow</code>, GIF transparent, gras/italique). Si aucune couleur n’est indiquée, le texte reste blanc automatiquement.
          </p>
        </div>
        {value.trim() && (
          <button
            type="button"
            onClick={() => onChange('')}
            className="rounded-lg border border-zinc-800 bg-[#0c0c0f] px-2.5 py-1 text-[11px] text-[#a1a1aa] hover:text-white cursor-pointer"
          >
            Réinitialiser
          </button>
        )}
      </div>

      {/* HTML Code Input */}
      <textarea
        rows={3}
        maxLength={600}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder='<span style="background: transparent url(/assets/sparkles.gif); color: #f59e0b; text-shadow: 0 0 8px currentColor;">{name}</span>'
        spellCheck={false}
        className="w-full rounded-xl border border-[#1f1f26] bg-[#0c0c0f] px-3 py-2 font-mono text-[11px] text-amber-100 placeholder:text-neutral-600 focus:border-amber-600 focus:outline-none"
      />

      {brokenUrls.length > 0 && (
        <div className="flex items-start gap-2 rounded-xl border border-amber-600/40 bg-amber-600/10 px-3 py-2 text-[11px] text-amber-200 leading-relaxed">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
          <div>
            Lien image/GIF indisponible ou supprimé par l’hébergeur (par exemple une image retirée sur Imgur). Il est masqué automatiquement pour éviter d’afficher un rectangle cassé derrière les noms.
          </div>
        </div>
      )}

      <p className="text-[11px] text-neutral-500 leading-relaxed">
        Placez <code className="font-mono text-[#d97706]">{'{name}'}</code> là où le nom doit apparaître. Classes animées :{' '}
        <code className="font-mono text-neutral-400">role-fx-glow</code>,{' '}
        <code className="font-mono text-neutral-400">role-fx-shine</code>,{' '}
        <code className="font-mono text-neutral-400">role-fx-fire</code>,{' '}
        <code className="font-mono text-neutral-400">role-fx-rainbow</code>,{' '}
        <code className="font-mono text-neutral-400">role-fx-pulse</code>.
      </p>

      {/* Live Preview */}
      <div className="rounded-xl border border-[#1f1f26] bg-[#0c0c0f] px-3.5 py-2.5 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs">
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-[#a1a1aa]">Aperçu groupe :</span>
          <StyledRoleText
            text={rolePreviewName || 'Nom du rôle'}
            html={value}
            className="font-semibold text-white"
          />
        </div>
        <div className="flex items-center gap-2">
          <span className="text-[11px] text-[#a1a1aa]">Aperçu membre :</span>
          <StyledRoleText
            text={memberPreviewName}
            html={value}
            className="font-semibold text-white"
          />
        </div>
      </div>
    </div>
  );
}
