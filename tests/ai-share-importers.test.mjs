import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGeminiBatchExecuteRequest,
  classifyAIShareURL,
  decodeReactRouterTurboPayload,
  extractChatGPTShare,
  extractGeminiBatchParams,
  extractGeminiShare,
  parseGeminiBatchExecutePayload
} from '../src/server/ai-share-importers.mjs';
import { parseArticleInProcess, parseGeminiShareInProcess } from '../src/server/parser-process.mjs';

test('AI share URL classifier normalizes public ChatGPT and Gemini links and rejects private chat URLs', () => {
  assert.deepEqual(classifyAIShareURL('https://chatgpt.com/share/6789abcd-ef01-2345-6789-abcdef012345/?utm_source=copy'), {
    kind: 'chatgpt-share',
    platform: 'chatgpt',
    shareId: '6789abcd-ef01-2345-6789-abcdef012345',
    canonicalURL: 'https://chatgpt.com/share/6789abcd-ef01-2345-6789-abcdef012345'
  });
  assert.deepEqual(classifyAIShareURL('https://chat.openai.com/share/6789abcd-ef01-2345-6789-abcdef012345'), {
    kind: 'chatgpt-share',
    platform: 'chatgpt',
    shareId: '6789abcd-ef01-2345-6789-abcdef012345',
    canonicalURL: 'https://chatgpt.com/share/6789abcd-ef01-2345-6789-abcdef012345'
  });
  assert.equal(classifyAIShareURL('https://chatgpt.com/s/p_abc12345')?.kind, 'chatgpt-post');
  assert.equal(classifyAIShareURL('https://chatgpt.com/c/6789abcd-ef01-2345-6789-abcdef012345')?.kind, 'chatgpt-private');
  assert.equal(classifyAIShareURL('https://chatgpt.com/share/e/6789abcd-ef01-2345-6789-abcdef012345')?.kind, 'chatgpt-private');

  assert.deepEqual(classifyAIShareURL('https://g.co/gemini/share/cfdcda400c5e'), {
    kind: 'gemini-share',
    platform: 'gemini',
    shareId: 'cfdcda400c5e',
    canonicalURL: 'https://gemini.google.com/share/cfdcda400c5e'
  });
  assert.deepEqual(classifyAIShareURL('https://gemini.google.com/u/0/share/cfdcda400c5e?hl=zh-CN'), {
    kind: 'gemini-share',
    platform: 'gemini',
    shareId: 'cfdcda400c5e',
    canonicalURL: 'https://gemini.google.com/share/cfdcda400c5e'
  });
  assert.equal(classifyAIShareURL('https://share.gemini.google/3klxEXHcOBOl')?.kind, 'gemini-short');
  assert.equal(classifyAIShareURL('https://gemini.google.com/app/abcdef123456')?.kind, 'gemini-private');
  assert.equal(classifyAIShareURL('https://example.com/share/12345678'), null);
});

test('ChatGPT React Router turbo-stream share pages are decoded with citations and images', async () => {
  // Build a realistic flattened React Router turbo-stream array
  const loader = [
    { _1: 2 }, // 0: root { loaderData: loader[2] }
    'loaderData', // 1
    { _3: 4 }, // 2: { "routes/share.$shareId.($action)": loader[4] }
    'routes/share.$shareId.($action)', // 3
    { _5: 6, _7: 8 }, // 4: { sharedConversationId, serverResponse }
    'sharedConversationId', // 5
    '6789abcd-ef01-2345-6789-abcdef012345', // 6
    'serverResponse', // 7
    { _9: 10 }, // 8: { data: loader[10] }
    'data', // 9
    { _11: 12, _13: 14, _15: 16, _17: 18, _19: 20 }, // 10
    'title', // 11
    '本地优先架构设计笔记', // 12
    'update_time', // 13
    1760000000, // 14
    'model', // 15
    { _21: 22 }, // 16
    'linear_conversation', // 17
    [23, 24, 25], // 18: 3 nodes (system, user, assistant)
    'mapping', // 19
    { _26: 27, _28: 29, _30: 31 }, // 20
    'slug', // 21
    'gpt-5', // 22
    { _32: 26 }, // 23: { id: "sys-1" }
    { _32: 28 }, // 24: { id: "usr-1" }
    { _32: 30 }, // 25: { id: "ast-1" }
    'sys-1', // 26
    { _33: 34 }, // 27: system node
    'usr-1', // 28
    { _33: 35 }, // 29: user node
    'ast-1', // 30
    { _33: 36 }, // 31: assistant node
    'id', // 32
    'message', // 33
    { _37: 38, _39: 40 }, // 34: system message
    { _37: 41, _39: 42 }, // 35: user message
    { _37: 43, _39: 44, _45: 46 }, // 36: assistant message
    'author', // 37
    { _47: 48 }, // 38
    'content', // 39
    { _49: 50, _51: 52 }, // 40
    { _47: 53 }, // 41
    { _49: 50, _51: 54 }, // 42
    { _47: 55 }, // 43
    { _49: 50, _51: 56 }, // 44
    'metadata', // 45
    { _57: 58 }, // 46
    'role', // 47
    'system', // 48
    'content_type', // 49
    'text', // 50
    'parts', // 51
    [59], // 52
    'user', // 53
    [60], // 54
    'assistant', // 55
    [61], // 56
    'content_references', // 57
    [62], // 58
    'Hidden system prompt', // 59
    '如何设计一个本地优先的阅读器应用？', // 60
    '核心原则是将 SQLite 作为本地唯一事实源 \uE200cite\uE202turn0search0\uE201。\n\n```ts\nexport const localFirst = true;\n```\n\n![架构图](https://cdn.oaistatic.com/diagram.png)', // 61
    { _63: 64, _65: 66 }, // 62
    'matched_text', // 63
    '\uE200cite\uE202turn0search0\uE201', // 64
    'items', // 65
    [67], // 66
    { _11: 68, _69: 70 }, // 67
    'Local-First Software', // 68
    'url', // 69
    'https://www.inkandswitch.com/local-first/' // 70
  ];

  const decoded = decodeReactRouterTurboPayload(loader);
  assert.equal(decoded.loaderData['routes/share.$shareId.($action)'].serverResponse.data.title, '本地优先架构设计笔记');

  const encodedChunk = JSON.stringify(JSON.stringify(loader));
  const html = `<!doctype html><html><head><title>ChatGPT</title></head><body><script>window.__reactRouterContext.streamController.enqueue(${encodedChunk});</script></body></html>`;
  const canonicalURL = 'https://chatgpt.com/share/6789abcd-ef01-2345-6789-abcdef012345';

  const article = extractChatGPTShare(html, canonicalURL);
  assert.equal(article.url, canonicalURL);
  assert.equal(article.title, '本地优先架构设计笔记');
  assert.equal(article.source, 'ChatGPT');
  assert.equal(article.author, 'gpt-5');
  assert.equal(article.metadata.platform, 'chatgpt');
  assert.equal(article.metadata.extractor, 'chatgpt-share-v1');
  assert.equal(article.metadata.turnCount, 2);
  assert.doesNotMatch(article.content, /Hidden system prompt/);
  assert.match(article.content, /## 提问\n\n如何设计一个本地优先的阅读器应用？/);
  assert.match(article.content, /## ChatGPT\n\n核心原则是将 SQLite 作为本地唯一事实源/);
  assert.match(article.content, /\[Local-First Software\]\(https:\/\/www\.inkandswitch\.com\/local-first\/\)/);
  assert.doesNotMatch(article.content, /\uE200/);
  assert.match(article.content, /!\[架构图\]\(__READER_LOCAL_IMAGE_0__\)/);
  assert.equal(article.metadata.inlineImages[0].url, 'https://cdn.oaistatic.com/diagram.png');

  // Verify the sandboxed parser worker handles ChatGPT share URLs cleanly
  const fromWorker = await parseArticleInProcess(html, canonicalURL);
  assert.equal(fromWorker.title, '本地优先架构设计笔记');
  assert.equal(fromWorker.metadata.platform, 'chatgpt');
});

test('ChatGPT legacy __NEXT_DATA__ shares and empty challenge pages behave safely', () => {
  const legacyPayload = {
    props: {
      pageProps: {
        serverResponse: {
          data: {
            conversation_id: 'legacy-1234',
            title: 'Legacy Share',
            model: { slug: 'gpt-4o' },
            linear_conversation: [
              { message: { author: { role: 'user' }, content: { content_type: 'text', parts: ['What is SQLite WAL?'] } } },
              { message: { author: { role: 'assistant' }, content: { content_type: 'text', parts: ['Write-Ahead Logging allows concurrent readers and a writer.'] } } }
            ]
          }
        }
      }
    }
  };
  const html = `<html><body><script id="__NEXT_DATA__" type="application/json">${JSON.stringify(legacyPayload)}</script></body></html>`;
  const article = extractChatGPTShare(html, 'https://chat.openai.com/share/6789abcd-ef01-2345-6789-abcdef012345');
  assert.equal(article.url, 'https://chatgpt.com/share/6789abcd-ef01-2345-6789-abcdef012345');
  assert.equal(article.title, 'Legacy Share');
  assert.match(article.content, /Write-Ahead Logging/);

  assert.throws(
    () => extractChatGPTShare('<html><body><h1>Just a moment...</h1></body></html>', 'https://chatgpt.com/share/6789abcd-ef01-2345-6789-abcdef012345'),
    /未能从该 ChatGPT 分享链接提取对话内容/
  );
});

test('Gemini batchexecute ujx1Bf payloads are extracted with raw Markdown cleanup and work inside parser worker', async () => {
  const initialHTML = '<html><head><title>Gemini</title><meta property="og:title" content="Postfix Mailhook 架构"></head><body><script>window.WIZ_global_data={"cfb2h":"boq_gemini-web-uiserver_20261106.06_p0","FdrFJe":"-1234567890"};</script></body></html>';
  const params = extractGeminiBatchParams(initialHTML);
  assert.equal(params.bl, 'boq_gemini-web-uiserver_20261106.06_p0');
  assert.equal(params.fsid, '-1234567890');

  const req = buildGeminiBatchExecuteRequest('cfdcda400c5e', params);
  assert.match(req.url, /^https:\/\/gemini\.google\.com\/_\/BardChatUi\/data\/batchexecute\?/);
  assert.match(req.url, /rpcids=ujx1Bf/);
  assert.match(req.body, /f\.req=/);

  const innerPayload = [
    [
      null,
      [
        [
          ['c_1', 'r_1'],
          null,
          [['请帮我写一段 Python 解析代码']],
          [[[
            'rc_1',
            ['这是完整示例：\n\n```python?code_reference&code_event_index=1\nprint("hello")\n```\n\n![示意图](https://lh3.googleusercontent.com/example.png)\n\n<FollowUp text="继续解释" />']
          ]]]
        ]
      ],
      [null, 'Python 解析示例']
    ]
  ];
  const envelope = JSON.stringify([['wrb.fr', 'ujx1Bf', JSON.stringify(innerPayload), null, null, null, 'generic']]);
  const batchBody = `)]}'\n\n${envelope.length}\n${envelope}\n`;

  const parsed = parseGeminiBatchExecutePayload(batchBody);
  assert.equal(parsed.title, 'Python 解析示例');
  assert.equal(parsed.turns.length, 2);

  const canonicalURL = 'https://gemini.google.com/share/cfdcda400c5e';
  const article = extractGeminiShare({ batchBody, html: initialHTML, canonicalURL });
  assert.equal(article.url, canonicalURL);
  assert.equal(article.title, 'Python 解析示例');
  assert.equal(article.source, 'Gemini');
  assert.equal(article.author, 'Gemini');
  assert.equal(article.metadata.platform, 'gemini');
  assert.equal(article.metadata.extractor, 'gemini-share-v1');
  assert.equal(article.metadata.turnCount, 2);
  assert.match(article.content, /## 提问\n\n请帮我写一段 Python 解析代码/);
  assert.match(article.content, /```python\nprint\("hello"\)\n```/);
  assert.doesNotMatch(article.content, /code_reference/);
  assert.doesNotMatch(article.content, /<FollowUp/);
  assert.match(article.content, /!\[示意图\]\(__READER_LOCAL_IMAGE_0__\)/);
  assert.equal(article.metadata.inlineImages[0].url, 'https://lh3.googleusercontent.com/example.png');

  // Verify sandboxed parser worker path
  const fromWorker = await parseGeminiShareInProcess({ batchBody, html: initialHTML, canonicalURL });
  assert.equal(fromWorker.title, 'Python 解析示例');
  assert.equal(fromWorker.metadata.platform, 'gemini');

  // Verify deleted / empty share fails closed
  assert.throws(
    () => extractGeminiShare({ batchBody: ")]}'\n[]", html: '<html><body></body></html>', canonicalURL }),
    /未能从该 Gemini 公开分享链接提取对话内容/
  );
});
