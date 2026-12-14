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

  useEffect(() => {
    if (urls.length === 0) return;

    const handleUpdate = () => setVersion((v) => v + 1);
    imageStatusListeners.add(handleUpdate);
    urls.forEach((url) => probeBackgroundImageUrl(url));

    return () => {
      imageStatusListeners.delete(handleUpdate);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlsKey]);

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

interface ParsedSafeStyle {
  style: React.CSSProperties;
  tintSparkleGif: boolean;
}

const TINTABLE_SPARKLES_URL_REGEX = /^url\("\/assets\/sparkles\.gif"\)$/i;
const HAS_TINTABLE_SPARKLES_REGEX = /url\("\/assets\/sparkles\.gif"\)/i;

function parseSafeInlineStyle(
  rawStyle: string,
  allowedLoadedUrls?: Set<string>
): ParsedSafeStyle {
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
  let tintSparkleGif = false;

  for (const decl of declarations) {
    const colonIdx = decl.indexOf(':');
    if (colonIdx === -1) continue;
    const prop = decl.slice(0, colonIdx).trim().toLowerCase();
    const rawVal = decl.slice(colonIdx + 1).trim();
    const safeVal = sanitizeCssValue(prop, rawVal, allowedLoadedUrls, hasTextClip);
    if (!safeVal) continue;

    if ((prop === 'background' || prop === 'background-image') && /url\s*\(/i.test(safeVal)) {
      const urlMatches = safeVal.match(/url\("[^"]+"\)/gi) || [];
      const onlyBuiltinSparkles =
        urlMatches.length > 0 &&
        urlMatches.every((u) => TINTABLE_SPARKLES_URL_REGEX.test(u)) &&
        HAS_TINTABLE_SPARKLES_REGEX.test(safeVal);
      if (onlyBuiltinSparkles) {
        tintSparkleGif = true;
        continue;
      }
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

  if (tintSparkleGif) {
    result.position = 'relative';
    result.display = 'inline-block';
    result.backgroundColor = 'transparent';
  } else if (hasBackgroundImageUrl) {
    result.backgroundColor = 'transparent';
    result.display = 'inline-block';
  }

  return { style: result as React.CSSProperties, tintSparkleGif };
}

function sanitizeClasses(rawClass: string): string | undefined {
  const kept = rawClass
    .split(/\s+/)
    .map((c) => c.trim())
    .filter((c) => ALLOWED_CLASSES.has(c));
  return kept.length > 0 ? kept.join(' ') : undefined;
}

function injectTextIntoTemplateString(
  rawText: string,
  displayText: string,
  keyPrefix: string
): React.ReactNode {
  if (!HAS_PLACEHOLDER_REGEX.test(rawText)) {
    return rawText;
  }
  const parts = rawText.split(PLACEHOLDER_REGEX);
  return parts.map((part, idx) => {
    if (
      idx % 2 === 1 &&
      (part.toLowerCase() === '{name}' ||
        part.toLowerCase() === '{nom}' ||
        part.toLowerCase() === '{username}' ||
        part.toLowerCase() === '%s')
    ) {
      return <React.Fragment key={`${keyPrefix}-p-${idx}`}>{displayText}</React.Fragment>;
    }
    return part ? <React.Fragment key={`${keyPrefix}-t-${idx}`}>{part}</React.Fragment> : null;
  });
}

function renderSafeNode(
  node: ChildNode,
  displayText: string,
  hasPlaceholder: boolean,
  tracker: { inserted: boolean },
  allowedLoadedUrls: Set<string>,
  depth: number,
  key: string
): React.ReactNode {
  if (depth > 8) return null;

  if (node.nodeType === Node.TEXT_NODE) {
    const content = node.textContent ?? '';
    if (!content) return null;
    if (hasPlaceholder && HAS_PLACEHOLDER_REGEX.test(content)) {
      tracker.inserted = true;
      return injectTextIntoTemplateString(content, displayText, key);
    }
    return content;
  }

  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }

  const el = node as HTMLElement;
  const tag = el.tagName.toLowerCase();

  if (DROPPED_TAGS.has(tag)) {
    return null;
  }

  const children: React.ReactNode[] = [];
  el.childNodes.forEach((child, idx) => {
    const rendered = renderSafeNode(
      child,
      displayText,
      hasPlaceholder,
      tracker,
      allowedLoadedUrls,
      depth + 1,
      `${key}-${idx}`
    );
    if (rendered !== null && rendered !== undefined && rendered !== false) {
      children.push(rendered);
    }
  });

  if (!ALLOWED_TAGS.has(tag)) {
    return children.length > 0 ? <React.Fragment key={key}>{children}</React.Fragment> : null;
  }

  const outputTag = tag === 'font' ? 'span' : tag;
  const rawStyle = el.getAttribute('style') || '';
  const parsedStyle = rawStyle
    ? parseSafeInlineStyle(rawStyle, allowedLoadedUrls)
    : { style: {} as React.CSSProperties, tintSparkleGif: false };
  const styleObj = parsedStyle.style;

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
  const props: Record<string, unknown> = { key };
  if (className) props.className = className;
  if (Object.keys(styleObj).length > 0) props.style = styleObj;

  const sparkleOverlay = parsedStyle.tintSparkleGif ? (
    <span
      key={`${key}-sparkles`}
      aria-hidden="true"
      style={{
        position: 'absolute',
        inset: '-2px -3px',
        pointerEvents: 'none',
        isolation: 'isolate',
        mixBlendMode: 'screen',
        overflow: 'hidden',
      }}
    >
      <span
        style={{
          position: 'absolute',
          inset: 0,
          backgroundColor: '#000000',
          backgroundImage: 'url("/assets/sparkles.gif?v=2")',
          backgroundRepeat: 'repeat',
        }}
      />
      <span
        style={{
          position: 'absolute',
          inset: 0,
          backgroundColor: 'currentColor',
          mixBlendMode: 'multiply',
        }}
      />
    </span>
  ) : null;

  if (!hasPlaceholder && !tracker.inserted) {
    tracker.inserted = true;
    return sparkleOverlay
      ? React.createElement(outputTag, props, ...children, displayText, sparkleOverlay)
      : React.createElement(outputTag, props, ...children, displayText);
  }

  return sparkleOverlay
    ? React.createElement(outputTag, props, ...children, sparkleOverlay)
    : React.createElement(outputTag, props, ...children);
}

export function getRoleTextColor(color?: string | null): string {
  switch (color) {
    case 'sky':
      return 'text-sky-400';
    case 'emerald':
      return 'text-emerald-400';
    case 'rose':
      return 'text-rose-400';
    case 'zinc':
      return 'text-zinc-300';
    default:
      return 'text-[#d97706]';
  }
}

interface StyledRoleTextProps {
  text: string;
  html?: string | null;
  className?: string;
}

export function StyledRoleText({ text, html, className }: StyledRoleTextProps) {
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

  if (!rawTemplate || typeof DOMParser === 'undefined') {
    return className ? <span className={className}>{text}</span> : <>{text}</>;
  }

  const template = normalizeForumHtml(rawTemplate);

  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(template, 'text/html');
    const body = doc.body;
    if (!body || body.childNodes.length === 0) {
      return className ? <span className={className}>{text}</span> : <>{text}</>;
    }

    const hasPlaceholder = HAS_PLACEHOLDER_REGEX.test(template);
    const tracker = { inserted: false };
    const nodes: React.ReactNode[] = [];
    body.childNodes.forEach((child, idx) => {
      const rendered = renderSafeNode(
        child,
        text,
        hasPlaceholder,
        tracker,
        allowedLoadedUrls,
        0,
        `rt-${idx}`
      );
      if (rendered !== null && rendered !== undefined && rendered !== false) {
        nodes.push(rendered);
      }
    });

    if (nodes.length === 0 || !tracker.inserted) {
      return className ? <span className={className}>{text}</span> : <>{text}</>;
    }

    return <span className={className}>{nodes}</span>;
  } catch {
    return className ? <span className={className}>{text}</span> : <>{text}</>;
  }
}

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
