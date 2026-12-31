import assert from 'node:assert/strict';
import test from 'node:test';

import {
  createRichNewsDocumentFromTiptap,
  createTiptapNewsDocument
} from '../src/lib/news-editor-document.mjs';

const document = {
  content: [
    { attrs: { level: 2 }, content: [{ text: 'Heading', type: 'text' }], type: 'heading' },
    {
      attrs: { layout: 'carousel' },
      content: [
        { attrs: { alt: 'First image', assetId: 'nma_0123456789abcdef0123456789abcdef' }, type: 'image' },
        { attrs: { alt: 'Second image', assetId: 'nma_abcdef0123456789abcdef0123456789' }, type: 'image' }
      ],
      type: 'imageGallery'
    },
    { attrs: { startAt: 5, videoId: 'dQw4w9WgXcQ' }, type: 'youtube' }
  ],
  format: 'tiptap-json-v1',
  type: 'doc'
};

test('round-trips the reviewed document subset while keeping the service format outside Tiptap', () => {
  assert.deepEqual(createTiptapNewsDocument(document), { type: 'doc', content: document.content });
  assert.deepEqual(createRichNewsDocumentFromTiptap({
    ...createTiptapNewsDocument(document),
    content: [{
      content: [{
        marks: [{ attrs: { class: null, href: 'https://bigfootds.com', rel: 'noopener', target: '_blank' }, type: 'link' }],
        text: 'A link',
        type: 'text'
      }],
      type: 'paragraph'
    }]
  }), {
    content: [{
      content: [{ marks: [{ attrs: { href: 'https://bigfootds.com' }, type: 'link' }], text: 'A link', type: 'text' }],
      type: 'paragraph'
    }],
    format: 'tiptap-json-v1',
    type: 'doc'
  });
});

test('rejects unsupported Tiptap nodes instead of serialising a partial article', () => {
  assert.throws(() => createRichNewsDocumentFromTiptap({
    content: [{ attrs: { src: 'https://untrusted.example/image.png' }, type: 'image' }],
    type: 'doc'
  }));
  assert.throws(() => createRichNewsDocumentFromTiptap({
    content: [{ type: 'codeBlock' }],
    type: 'doc'
  }));
});

test('preserves empty editor paragraphs as service-valid blank blocks, including nested blocks', () => {
  const input = { type: 'doc', content: [
    { type: 'paragraph', content: [{ type: 'text', text: 'First' }] },
    { type: 'paragraph' },
    { type: 'paragraph', content: [] },
    { type: 'blockquote', content: [{ type: 'paragraph' }] },
    { type: 'bulletList', content: [{ type: 'listItem', content: [{ type: 'paragraph' }] }] }
  ] };
  const blank = { type: 'paragraph', content: [{ type: 'text', text: ' ' }] };
  const result = createRichNewsDocumentFromTiptap(input);
  assert.deepEqual(result.content, [
    input.content[0], blank, blank,
    { type: 'blockquote', content: [blank] },
    { type: 'bulletList', content: [{ type: 'listItem', content: [blank] }] }
  ]);
  assert.deepEqual(createRichNewsDocumentFromTiptap(createTiptapNewsDocument(result)), result);
  assert.equal(input.content[1].content, undefined);
});

test('keeps blank headings as paragraph spacing without changing adjacent headings or the editor', () => {
  const heading = { type: 'heading', attrs: { level: 2 } };
  const named = { ...heading, content: [{ type: 'text', text: 'Other works' }] };
  const content = [heading, { ...heading, attrs: { level: 3 }, content: [] },
    { ...heading, attrs: { level: 4 }, content: [{ type: 'text', text: '  ' }] }, named];
  const blank = { type: 'paragraph', content: [{ type: 'text', text: ' ' }] };
  const result = createRichNewsDocumentFromTiptap({ type: 'doc', content });
  assert.deepEqual(result.content, [blank, blank, blank, named]);
  assert.equal(heading.type, 'heading');
  assert.deepEqual(createRichNewsDocumentFromTiptap(createTiptapNewsDocument(result)), result);
});

test('rejects malformed paragraphs, invalid heading levels and unsupported inline nodes even on blank lines', () => {
  for (const content of [null, 'text', 42, [{ type: 'hardBreak' }]]) {
    assert.throws(() => createRichNewsDocumentFromTiptap({ type: 'doc', content: [{ type: 'paragraph', content }] }));
  }
  for (const attrs of [{ level: 1 }, { level: 5 }]) {
    assert.throws(() => createRichNewsDocumentFromTiptap({ type: 'doc', content: [{ type: 'heading', attrs }] }));
  }
  for (const content of [null, 'text', [{ type: 'hardBreak' }], [{ type: 'text', text: ' ', marks: [{ type: 'bad' }] }]]) {
    assert.throws(() => createRichNewsDocumentFromTiptap({
      type: 'doc', content: [{ type: 'heading', attrs: { level: 2 }, content }]
    }));
  }
});
