import { parseHTML } from 'linkedom';

const MAX_INLINE_IMAGES = 16;
const MAX_DECODE_DEPTH = 64;
const DEFAULT_GEMINI_BL = 'boq_gemini-web-uiserver_20261106.06_p0';

function detectLanguage(text) {
  const sample = String(text || '').slice(0, 2000);
  const cjk = (sample.match(/[\u3400-\u9fff]/g) || []).length;
  return cjk > sample.length * 0.08 ? 'zh' : 'en';
}

function stripDirectionalChars(value) {
  return String(value || '').replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '');
}

function absoluteHTTPURL(value, baseURL) {
  if (!value || /^data:|^blob:|^javascript:/i.test(String(value).trim())) return null;
  try {
    const url = new URL(String(value).trim(), baseURL);
    return ['http:', 'https:'].includes(url.protocol) ? url.toString() : null;
  } catch {
    return null;
  }
}

function plainTextExcerpt(markdown) {
  return String(markdown || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[`*_~>|]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function metaContent(document, selectors) {
  for (const selector of selectors) {
    const value = document.querySelector(selector)?.getAttribute('content')?.trim();
    if (value) return value;
  }
  return '';
}

function queueMarkdownInlineImages(markdown, canonicalURL) {
  const inlineImages = [];
  const imageTokens = new Map();
  const sourceURLs = new Set();
  const rewritten = String(markdown || '').replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, (match, alt, rawTarget) => {
    const cleanedTarget = rawTarget.replace(/^<|>$/g, '');
    const remoteURL = absoluteHTTPURL(cleanedTarget, canonicalURL);
    if (!remoteURL) return match;
    sourceURLs.add(remoteURL);
    let token = imageTokens.get(remoteURL);
    if (!token && inlineImages.length < MAX_INLINE_IMAGES) {
      token = `__READER_LOCAL_IMAGE_${inlineImages.length}__`;
      imageTokens.set(remoteURL, token);
      inlineImages.push({ token, url: remoteURL, alt: String(alt || '').trim().slice(0, 180) });
    }
    if (token) return `![${alt}](${token})`;
    const safeRemote = remoteURL.replaceAll('>', '%3E');
    return `[${String(alt || '').trim() || '在线图片'} · 未离线保存](<${safeRemote}>)`;
  });
  return {
    markdown: rewritten,
    inlineImages,
    inlineImageTotal: sourceURLs.size
  };
}

export function classifyAIShareURL(value) {
  let url;
  try {
    url = new URL(String(value || '').trim());
  } catch {
    return null;
  }
  if (!['http:', 'https:'].includes(url.protocol)) return null;
  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  const pathname = url.pathname.replace(/\/+$/, '') || '/';

  if (host === 'chatgpt.com' || host === 'chat.openai.com') {
    if (/^\/share\/e\/[a-zA-Z0-9_-]+$/i.test(pathname)) {
      return {
        kind: 'chatgpt-private',
        platform: 'chatgpt',
        error: '该链接是 ChatGPT 企业/受限分享链接，无法公开读取，请在浏览器中打开并复制正文后用 Markdown 导入'
      };
    }
    const shareMatch = pathname.match(/^\/share\/([a-zA-Z0-9_-]{8,128})$/);
    if (shareMatch) {
      return {
        kind: 'chatgpt-share',
        platform: 'chatgpt',
        shareId: shareMatch[1],
        canonicalURL: `https://chatgpt.com/share/${shareMatch[1]}`
      };
    }
    const postMatch = pathname.match(/^\/s\/([a-zA-Z0-9_-]{4,128})$/);
    if (postMatch) {
      return {
        kind: 'chatgpt-post',
        platform: 'chatgpt',
        shareId: postMatch[1],
        canonicalURL: `https://chatgpt.com/s/${postMatch[1]}`
      };
    }
    if (/^\/c\/|^\/g\/[^/]+\/c\//i.test(pathname)) {
      return {
        kind: 'chatgpt-private',
        platform: 'chatgpt',
        error: '该链接是私有 ChatGPT 对话链接，无法公开读取。请先在 ChatGPT 中点击“共享 → 创建公开链接”，再使用 https://chatgpt.com/share/... 链接导入'
      };
    }
    return null;
  }

  if (host === 'gemini.google.com') {
    const shareMatch = pathname.match(/^(?:\/u\/\d+)?\/share\/([a-zA-Z0-9_-]{4,128})$/);
    if (shareMatch) {
      return {
        kind: 'gemini-share',
        platform: 'gemini',
        shareId: shareMatch[1],
        canonicalURL: `https://gemini.google.com/share/${shareMatch[1]}`
      };
    }
    if (/^(?:\/u\/\d+)?\/app(?:\/|$)/i.test(pathname)) {
      return {
        kind: 'gemini-private',
        platform: 'gemini',
        error: '该链接是私有 Gemini 对话链接，无法公开读取。请先在 Gemini 中点击“分享 → 创建公开链接”，再使用公开分享链接导入'
      };
    }
    return null;
  }

  if (host === 'g.co') {
    const match = pathname.match(/^\/gemini\/share\/([a-zA-Z0-9_-]{4,128})$/i);
    if (match) {
      return {
        kind: 'gemini-share',
        platform: 'gemini',
        shareId: match[1],
        canonicalURL: `https://gemini.google.com/share/${match[1]}`
      };
    }
    return null;
  }

  if (host === 'share.gemini.google') {
    const match = pathname.match(/^\/([a-zA-Z0-9_-]{4,128})$/);
    if (match) {
      return {
        kind: 'gemini-short',
        platform: 'gemini',
        shareId: match[1],
        canonicalURL: `https://share.gemini.google/${match[1]}`
      };
    }
    return null;
  }

  return null;
}

export function normalizeChatGPTShareURL(value) {
  const info = classifyAIShareURL(value);
  if (info?.platform === 'chatgpt' && info.canonicalURL) return info.canonicalURL;
  return new URL(value).toString();
}

export function normalizeGeminiShareURL(value) {
  const info = classifyAIShareURL(value);
  if (info?.platform === 'gemini' && info.canonicalURL) return info.canonicalURL;
  return new URL(value).toString();
}

function extractJSONStringLiteral(source, quoteIndex) {
  if (source[quoteIndex] !== '"') return null;
  let index = quoteIndex + 1;
  while (index < source.length) {
    const ch = source[index];
    if (ch === '\\') {
      index += 2;
      continue;
    }
    if (ch === '"') {
      const raw = source.slice(quoteIndex, index + 1);
      try {
        return { value: JSON.parse(raw), nextIndex: index + 1 };
      } catch {
        return null;
      }
    }
    index += 1;
  }
  return null;
}

export function extractReactRouterTurboPayloads(html) {
  const { document } = parseHTML(html);
  const payloads = [];
  for (const script of document.querySelectorAll('script')) {
    const text = script.textContent || '';
    if (!text.includes('streamController.enqueue(')) continue;
    let searchFrom = 0;
    while (searchFrom < text.length) {
      const anchor = text.indexOf('streamController.enqueue(', searchFrom);
      if (anchor < 0) break;
      let cursor = anchor + 'streamController.enqueue('.length;
      while (cursor < text.length && /\s/.test(text[cursor])) cursor += 1;
      if (text[cursor] === '"') {
        const parsedLiteral = extractJSONStringLiteral(text, cursor);
        if (!parsedLiteral) {
          searchFrom = cursor + 1;
          continue;
        }
        searchFrom = parsedLiteral.nextIndex;
        const inner = String(parsedLiteral.value || '').trim();
        if (inner.startsWith('[')) {
          try {
            const parsed = JSON.parse(inner);
            if (Array.isArray(parsed)) payloads.push(parsed);
          } catch {}
        }
      } else {
        searchFrom = cursor + 1;
      }
    }
  }
  return payloads;
}

export function decodeReactRouterTurboPayload(loader) {
  if (!Array.isArray(loader) || !loader.length) return null;
  const cache = new Map();
  const visiting = new Set();

  const decodeKey = (rawKey) => {
    if (typeof rawKey === 'string' && /^_\d+$/.test(rawKey)) {
      const idx = Number.parseInt(rawKey.slice(1), 10);
      if (idx >= 0 && idx < loader.length && typeof loader[idx] === 'string') return loader[idx];
    }
    return String(rawKey);
  };

  const resolveStructure = (raw, depth) => {
    if (depth > MAX_DECODE_DEPTH || raw === null || raw === undefined) return raw;
    if (typeof raw !== 'object') return raw;
    if (Array.isArray(raw)) {
      if (raw.length === 2 && raw[0] === 'D' && typeof raw[1] === 'number') {
        return new Date(raw[1]).toISOString();
      }
      return raw.map((item) => resolveRef(item, depth + 1));
    }
    const output = {};
    for (const [key, value] of Object.entries(raw)) {
      output[decodeKey(key)] = resolveRef(value, depth + 1);
    }
    return output;
  };

  const resolveRef = (value, depth = 0) => {
    if (depth > MAX_DECODE_DEPTH) return null;
    if (typeof value === 'number' && Number.isInteger(value)) {
      if (value < 0) return null;
      if (value >= loader.length) return value;
      if (cache.has(value)) return cache.get(value);
      if (visiting.has(value)) return null;
      visiting.add(value);
      const target = loader[value];
      const resolved = (target !== null && typeof target === 'object')
        ? resolveStructure(target, depth + 1)
        : target;
      visiting.delete(value);
      cache.set(value, resolved);
      return resolved;
    }
    if (value !== null && typeof value === 'object') {
      return resolveStructure(value, depth + 1);
    }
    return value;
  };

  const root = resolveRef(0, 0);
  if (root && typeof root === 'object' && !Array.isArray(root)) return root;

  const fallback = {};
  for (let index = 1; index + 1 < loader.length; index += 2) {
    const key = loader[index];
    if (typeof key === 'string' && !(key in fallback)) {
      fallback[key] = resolveRef(loader[index + 1], 0);
    }
  }
  return fallback;
}

function applyChatGPTContentReferences(text, metadata) {
  let result = String(text || '');
  const references = Array.isArray(metadata?.content_references) ? metadata.content_references : [];
  for (const reference of references) {
    if (!reference || typeof reference !== 'object') continue;
    const matched = typeof reference.matched_text === 'string' ? reference.matched_text : '';
    if (!matched || !result.includes(matched)) continue;
    const items = Array.isArray(reference.items) ? reference.items : [];
    const safeURLs = Array.isArray(reference.safe_urls) ? reference.safe_urls : [];
    const links = [];
    for (const item of items) {
      const url = absoluteHTTPURL(item?.url, 'https://chatgpt.com/');
      if (!url) continue;
      const label = String(item?.title || item?.attribution || new URL(url).hostname).replaceAll('[', '\\[').replaceAll(']', '\\]').trim();
      links.push(`[${label}](${url})`);
    }
    if (!links.length) {
      for (const rawURL of safeURLs) {
        const url = absoluteHTTPURL(rawURL, 'https://chatgpt.com/');
        if (url) links.push(`[${new URL(url).hostname}](${url})`);
      }
    }
    const replacement = links.length ? ` (${links.join(' · ')})` : '';
    result = result.split(matched).join(replacement);
  }
  // Strip any remaining OpenAI Private Use Area citation tokens.
  result = result.replace(/\uE200[^\uE201]*\uE201/g, '').replace(/[\uE200-\uE20F]/g, '');
  return result;
}

function flattenChatGPTMessage(message) {
  if (!message || typeof message !== 'object') return null;
  const role = String(message.author?.role || '').toLowerCase();
  if (!role || role === 'system') return null;
  const metadata = message.metadata && typeof message.metadata === 'object' ? message.metadata : {};
  if (metadata.is_visually_hidden_from_conversation) return null;
  const content = message.content && typeof message.content === 'object' ? message.content : null;
  if (!content) return null;

  const contentType = String(content.content_type || 'text').toLowerCase();
  let body = '';

  if (contentType === 'thoughts' || contentType === 'reasoning_recap') {
    return null;
  }

  if (contentType === 'code' && typeof content.text === 'string') {
    const code = content.text.trim();
    if (!code) return null;
    const lang = typeof content.language === 'string' && content.language !== 'unknown' ? content.language : '';
    body = `\`\`\`${lang}\n${code}\n\`\`\``;
  } else if (Array.isArray(content.parts)) {
    const pieces = [];
    for (const part of content.parts) {
      if (typeof part === 'string') {
        const cleaned = part.trim();
        if (cleaned) pieces.push(cleaned);
      } else if (part && typeof part === 'object') {
        if (typeof part.text === 'string' && part.text.trim()) {
          pieces.push(part.text.trim());
        } else if (part.content_type === 'image_asset_pointer') {
          const url = absoluteHTTPURL(part.metadata?.dalle?.url || part.url, 'https://chatgpt.com/');
          const prompt = String(part.metadata?.dalle?.prompt || '').trim().slice(0, 120);
          if (url) pieces.push(`![${prompt || '图片'}](${url})`);
          else if (prompt) pieces.push(`> [图片：${prompt}]`);
          else pieces.push('> [图片附件]');
        }
      }
    }
    body = pieces.join('\n\n');
  } else if (typeof content.text === 'string') {
    body = content.text.trim();
  }

  body = applyChatGPTContentReferences(body, metadata).trim();
  if (!body) return null;

  if (role === 'tool') {
    return null;
  }

  return {
    role: role === 'user' ? 'user' : 'assistant',
    content: body,
    createdAt: typeof message.create_time === 'number' && Number.isFinite(message.create_time) ? message.create_time : null
  };
}

function collectChatGPTMessagesFromData(data) {
  if (!data || typeof data !== 'object') return [];
  const mapping = data.mapping && typeof data.mapping === 'object' ? data.mapping : {};
  const linear = Array.isArray(data.linear_conversation) ? data.linear_conversation : [];
  const rawMessages = [];

  if (linear.length) {
    for (const entry of linear) {
      const node = (entry && typeof entry === 'object' && entry.message)
        ? entry
        : (typeof entry?.id === 'string' ? mapping[entry.id] : null);
      if (node?.message) rawMessages.push(node.message);
    }
  } else if (typeof data.current_node === 'string' && mapping[data.current_node]) {
    const chain = [];
    const seen = new Set();
    let cursor = data.current_node;
    while (cursor && !seen.has(cursor) && mapping[cursor]) {
      seen.add(cursor);
      chain.push(mapping[cursor]);
      cursor = mapping[cursor].parent;
    }
    chain.reverse();
    for (const node of chain) {
      if (node?.message) rawMessages.push(node.message);
    }
  }

  return rawMessages.map(flattenChatGPTMessage).filter(Boolean);
}

function collectChatGPTPostMessages(post) {
  if (!post || typeof post !== 'object') return [];
  const rawMessages = [];
  const attachments = Array.isArray(post.attachments) ? post.attachments : [];
  for (const attachment of attachments) {
    if (attachment?.kind === 'message_slice' && Array.isArray(attachment.messages)) {
      for (const message of attachment.messages) {
        rawMessages.push(message);
        const widgetStateRaw = message?.metadata?.chatgpt_sdk?.widget_state;
        if (typeof widgetStateRaw === 'string') {
          try {
            const widgetState = JSON.parse(widgetStateRaw);
            if (widgetState?.report_message && typeof widgetState.report_message === 'object') {
              rawMessages.push(widgetState.report_message);
            }
          } catch {}
        }
      }
    }
  }
  return rawMessages.map(flattenChatGPTMessage).filter(Boolean);
}

function findChatGPTConversationInLoaderData(loaderData) {
  if (!loaderData || typeof loaderData !== 'object') return null;
  for (const route of Object.values(loaderData)) {
    if (!route || typeof route !== 'object') continue;
    const data = route.serverResponse?.data;
    if (data && typeof data === 'object' && (Array.isArray(data.linear_conversation) || data.mapping)) {
      return {
        kind: 'share',
        shareId: typeof route.sharedConversationId === 'string' ? route.sharedConversationId : String(data.conversation_id || ''),
        title: typeof data.title === 'string' ? data.title.trim() : '',
        model: typeof data.model?.slug === 'string' ? data.model.slug.trim() : '',
        updatedAt: typeof data.update_time === 'number' && Number.isFinite(data.update_time) ? data.update_time : null,
        turns: collectChatGPTMessagesFromData(data)
      };
    }
    const post = route.postWithProfile?.post;
    if (post && typeof post === 'object') {
      const turns = collectChatGPTPostMessages(post);
      if (turns.length) {
        return {
          kind: 'post',
          shareId: typeof post.id === 'string' ? post.id : '',
          title: typeof post.text === 'string' ? post.text.trim() : '',
          model: '',
          updatedAt: typeof post.posted_at === 'number' && Number.isFinite(post.posted_at) ? post.posted_at : null,
          turns
        };
      }
    }
  }
  return null;
}

function extractChatGPTFromLegacyNextData(html) {
  const { document } = parseHTML(html);
  const script = document.querySelector('script#__NEXT_DATA__');
  if (!script?.textContent) return null;
  let payload;
  try {
    payload = JSON.parse(script.textContent);
  } catch {
    return null;
  }
  const data = payload?.props?.pageProps?.serverResponse?.data;
  if (!data || typeof data !== 'object') return null;
  const turns = collectChatGPTMessagesFromData(data);
  if (!turns.length) return null;
  return {
    kind: 'legacy-share',
    shareId: typeof data.conversation_id === 'string' ? data.conversation_id : '',
    title: typeof data.title === 'string' ? data.title.trim() : '',
    model: typeof data.model?.slug === 'string' ? data.model.slug.trim() : '',
    updatedAt: typeof data.update_time === 'number' && Number.isFinite(data.update_time) ? data.update_time : null,
    turns
  };
}

function extractChatGPTFromDOM(html) {
  const { document } = parseHTML(html);
  const nodes = [...document.querySelectorAll('[data-message-author-role]')];
  if (!nodes.length) return null;
  const turns = [];
  for (const node of nodes) {
    const role = String(node.getAttribute('data-message-author-role') || '').toLowerCase();
    if (role !== 'user' && role !== 'assistant') continue;
    const text = (node.textContent || '').trim();
    if (!text) continue;
    turns.push({ role, content: text, createdAt: null });
  }
  if (!turns.length) return null;
  const title = (metaContent(document, ['meta[property="og:title"]', 'meta[name="twitter:title"]']) || document.title || '')
    .replace(/\s*[-|–]\s*ChatGPT\s*$/i, '')
    .trim();
  return { kind: 'dom', shareId: '', title, model: '', updatedAt: null, turns };
}

function formatConversationMarkdown(turns, assistantLabel) {
  const sections = [];
  for (const turn of turns) {
    const heading = turn.role === 'user' ? '## 提问' : `## ${assistantLabel}`;
    sections.push(`${heading}\n\n${turn.content.trim()}`);
  }
  return sections.join('\n\n---\n\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function extractChatGPTShare(html, canonicalURL) {
  const normalizedURL = normalizeChatGPTShareURL(canonicalURL);
  const urlInfo = classifyAIShareURL(normalizedURL);
  let extracted = null;

  for (const payload of extractReactRouterTurboPayloads(html)) {
    const decoded = decodeReactRouterTurboPayload(payload);
    const found = findChatGPTConversationInLoaderData(decoded?.loaderData);
    if (found?.turns?.length) {
      extracted = found;
      break;
    }
  }
  if (!extracted) extracted = extractChatGPTFromLegacyNextData(html);
  if (!extracted) extracted = extractChatGPTFromDOM(html);

  if (!extracted || !extracted.turns.length) {
    throw new Error('未能从该 ChatGPT 分享链接提取对话内容：链接可能已失效、未设为公开，或当前受到平台访问验证限制');
  }

  const { document } = parseHTML(html);
  const metaTitle = (metaContent(document, ['meta[property="og:title"]', 'meta[name="twitter:title"]']) || document.title || '')
    .replace(/^ChatGPT\s*[-–—:|]\s*/i, '')
    .replace(/\s*[-–—:|]\s*ChatGPT\s*$/i, '')
    .trim();
  const fallbackTitle = extracted.turns[0].content.split('\n')[0].replace(/^#+\s*/, '').trim().slice(0, 80);
  const title = (extracted.title || metaTitle || fallbackTitle || 'ChatGPT 分享对话').slice(0, 500);

  const rawMarkdown = formatConversationMarkdown(extracted.turns, 'ChatGPT');
  const prepared = queueMarkdownInlineImages(rawMarkdown, normalizedURL);
  const excerpt = plainTextExcerpt(prepared.markdown).slice(0, 220) || title;
  const leadImage = prepared.inlineImages.length
    ? null
    : absoluteHTTPURL(metaContent(document, ['meta[property="og:image:secure_url"]', 'meta[property="og:image"]']), normalizedURL);
  const publishedAt = extracted.updatedAt
    ? new Date(extracted.updatedAt > 1e12 ? extracted.updatedAt : extracted.updatedAt * 1000).toISOString()
    : null;

  return {
    url: normalizedURL,
    title,
    source: 'ChatGPT',
    author: (extracted.model || 'ChatGPT').slice(0, 200),
    type: 'article',
    language: detectLanguage(prepared.markdown),
    published_at: publishedAt,
    excerpt: excerpt.slice(0, 500),
    content: prepared.markdown,
    metadata: {
      importedAt: new Date().toISOString(),
      extractor: 'chatgpt-share-v1',
      platform: 'chatgpt',
      shareId: extracted.shareId || urlInfo?.shareId || '',
      shareKind: extracted.kind,
      model: extracted.model || '',
      turnCount: extracted.turns.length,
      leadImage,
      inlineImages: prepared.inlineImages,
      inlineImageCount: prepared.inlineImageTotal,
      inlineImageQueued: prepared.inlineImages.length
    }
  };
}

export function extractGeminiBatchParams(html) {
  const bl = String(html || '').match(/"cfb2h":"([^"]+)"/)?.[1] || DEFAULT_GEMINI_BL;
  const fsid = String(html || '').match(/"FdrFJe":"([^"]+)"/)?.[1] || '';
  return { bl, fsid };
}

export function buildGeminiBatchExecuteRequest(shareId, { bl = DEFAULT_GEMINI_BL, fsid = '' } = {}) {
  const safeId = String(shareId || '').trim();
  if (!/^[a-zA-Z0-9_-]{4,128}$/.test(safeId)) throw new Error('Gemini 分享链接 ID 无效');
  const rpcId = 'ujx1Bf';
  const query = new URLSearchParams({
    rpcids: rpcId,
    'source-path': `/share/${safeId}`,
    bl,
    ...(fsid ? { 'f.sid': fsid } : {}),
    hl: 'zh-CN',
    _reqid: '12345',
    rt: 'c'
  });
  const payload = JSON.stringify([[[rpcId, JSON.stringify([null, safeId]), null, 'generic']]]);
  return {
    url: `https://gemini.google.com/_/BardChatUi/data/batchexecute?${query.toString()}`,
    body: new URLSearchParams({ 'f.req': payload }).toString(),
    contentType: 'application/x-www-form-urlencoded;charset=UTF-8'
  };
}

function cleanGeminiResponseMarkdown(text) {
  return stripDirectionalChars(text)
    .replace(/^[ \t]*<FollowUp\b[^>]*\/>[ \t]*$\n?/gm, '')
    .replace(/^([ \t]*`{3,}[^\s`?]+)\?\S*$/gm, '$1')
    .trim();
}

export function parseGeminiBatchExecutePayload(body) {
  const rpcId = 'ujx1Bf';
  for (const line of String(body || '').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('[') || !trimmed.includes('"wrb.fr"') || !trimmed.includes(rpcId)) continue;
    let outer;
    try {
      outer = JSON.parse(trimmed);
    } catch {
      continue;
    }
    if (!Array.isArray(outer)) continue;
    for (const envelope of outer) {
      if (!Array.isArray(envelope) || envelope[0] !== 'wrb.fr' || envelope[1] !== rpcId) continue;
      if (typeof envelope[2] !== 'string') continue;
      let inner;
      try {
        inner = JSON.parse(envelope[2]);
      } catch {
        continue;
      }
      if (!Array.isArray(inner) || !Array.isArray(inner[0])) continue;
      const root = inner[0];
      const rawTurns = Array.isArray(root[1]) ? root[1] : [];
      const turns = [];
      for (const turn of rawTurns) {
        if (!Array.isArray(turn) || turn.length < 4) continue;
        const promptRaw = turn[2]?.[0]?.[0];
        if (typeof promptRaw === 'string') {
          const prompt = stripDirectionalChars(promptRaw).trim();
          if (prompt) turns.push({ role: 'user', content: prompt });
        }
        const replyRaw = turn[3]?.[0]?.[0]?.[1]?.[0];
        if (typeof replyRaw === 'string') {
          const reply = cleanGeminiResponseMarkdown(replyRaw);
          if (reply) turns.push({ role: 'assistant', content: reply });
        }
      }
      const titleRaw = Array.isArray(root[2]) && typeof root[2][1] === 'string' ? stripDirectionalChars(root[2][1]).trim() : '';
      if (turns.length) return { title: titleRaw, turns };
    }
  }
  return null;
}

function extractGeminiFromDOM(html) {
  const { document } = parseHTML(html);
  const queryNodes = [...document.querySelectorAll('user-query, [data-test-id="user-query"], .query-text')];
  const responseNodes = [...document.querySelectorAll('message-content, model-response .markdown, [data-test-id="model-response"]')];
  if (!queryNodes.length && !responseNodes.length) return null;
  const turns = [];
  const max = Math.max(queryNodes.length, responseNodes.length);
  for (let index = 0; index < max; index += 1) {
    const qText = stripDirectionalChars(queryNodes[index]?.textContent || '').trim();
    if (qText) turns.push({ role: 'user', content: qText });
    const aText = cleanGeminiResponseMarkdown(responseNodes[index]?.textContent || '');
    if (aText) turns.push({ role: 'assistant', content: aText });
  }
  if (!turns.length) return null;
  const title = (metaContent(document, ['meta[property="og:title"]', 'meta[name="twitter:title"]']) || document.title || '')
    .replace(/\s*[-–—|]\s*(?:Google\s+)?Gemini\s*$/i, '')
    .trim();
  return { title, turns };
}

export function extractGeminiShare({ batchBody = '', html = '', canonicalURL }) {
  const normalizedURL = normalizeGeminiShareURL(canonicalURL);
  const urlInfo = classifyAIShareURL(normalizedURL);
  const parsed = (batchBody ? parseGeminiBatchExecutePayload(batchBody) : null)
    || (html ? extractGeminiFromDOM(html) : null);

  if (!parsed || !parsed.turns.length) {
    throw new Error('未能从该 Gemini 公开分享链接提取对话内容：链接可能已取消分享、仅限账号访问，或平台接口已变更');
  }

  let metaTitle = '';
  let ogImage = null;
  if (html) {
    const { document } = parseHTML(html);
    metaTitle = (metaContent(document, ['meta[property="og:title"]', 'meta[name="twitter:title"]']) || document.title || '')
      .replace(/^‎+/, '')
      .replace(/\s*[-–—|]\s*(?:Google\s+)?Gemini\s*$/i, '')
      .replace(/^Gemini\s*$/i, '')
      .trim();
    ogImage = absoluteHTTPURL(metaContent(document, ['meta[property="og:image:secure_url"]', 'meta[property="og:image"]']), normalizedURL);
  }

  const fallbackTitle = parsed.turns[0].content.split('\n')[0].replace(/^#+\s*/, '').trim().slice(0, 80);
  const title = (parsed.title || metaTitle || fallbackTitle || 'Gemini 分享对话').slice(0, 500);
  const rawMarkdown = formatConversationMarkdown(parsed.turns, 'Gemini');
  const prepared = queueMarkdownInlineImages(rawMarkdown, normalizedURL);
  const excerpt = plainTextExcerpt(prepared.markdown).slice(0, 220) || title;
  const leadImage = prepared.inlineImages.length ? null : ogImage;

  return {
    url: normalizedURL,
    title,
    source: 'Gemini',
    author: 'Gemini',
    type: 'article',
    language: detectLanguage(prepared.markdown),
    published_at: null,
    excerpt: excerpt.slice(0, 500),
    content: prepared.markdown,
    metadata: {
      importedAt: new Date().toISOString(),
      extractor: 'gemini-share-v1',
      platform: 'gemini',
      shareId: urlInfo?.shareId || '',
      turnCount: parsed.turns.length,
      leadImage,
      inlineImages: prepared.inlineImages,
      inlineImageCount: prepared.inlineImageTotal,
      inlineImageQueued: prepared.inlineImages.length
    }
  };
}
