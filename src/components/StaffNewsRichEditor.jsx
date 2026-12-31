import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { NewsYoutube } from '../lib/news-editor-extensions.mjs';
import { StaffNewsDocumentPreview } from './StaffNewsDocumentPreview.jsx';
import { useEffect, useId, useState } from 'react';
import { editableMedia, MediaContext, NewsMediaPicker } from './NewsMediaPicker.jsx';

/**
 * Hosts the bounded Tiptap surface and applies lifecycle lock changes to the
 * existing editor instance. Tiptap does not update `editable` from later hook
 * options, so publication transitions require the explicit effect below.
 */
export function StaffNewsRichEditor({ assets = [], disabled, document, onChange, onReady, onUpload, onVideo }) {
  const tabId = useId();
  const [picker, setPicker] = useState();
  const [insertError, setInsertError] = useState('');
  const [mode, setMode] = useState('write');
  const [linkEditor, setLinkEditor] = useState(undefined);
  const [previewDocument, setPreviewDocument] = useState(document);
  const editor = useEditor({
    content: document,
    editable: !disabled,
    editorProps: { attributes: { role: 'textbox', 'aria-label': 'Article body', 'aria-multiline': 'true' } },
    extensions: [
      StarterKit.configure({ codeBlock: false, heading: { levels: [2, 3, 4] } }),
      ...editableMedia,
      NewsYoutube
    ],
    immediatelyRender: false,
    onUpdate: ({ editor: nextEditor }) => {
      const nextDocument = nextEditor.getJSON();
      setPreviewDocument(nextDocument);
      onChange(nextDocument);
    }
  });

  useEffect(() => {
    onReady?.(editor);
    return () => onReady?.(null);
  }, [editor, onReady]);

  useEffect(() => {
    editor?.setEditable(!disabled, false);
    if (disabled) {
      setPicker(undefined);
      setLinkEditor(undefined);
    }
  }, [disabled, editor]);

  function open(position) {
    if (!editor || disabled || !editor.isEditable) return;
    const { selection, doc } = editor.state;
    const pos = position ?? selection.to;
    const block = position === undefined ? null : doc.nodeAt(position);
    if (!block && selection.$to.depth > 1) {
      setInsertError('Move the cursor out of a list or quote to insert media.');
      return;
    }
    setLinkEditor(undefined);
    setInsertError('');
    setPicker({ block, pos, doc });
  }

  function shortcut(event) {
    const insert = (event.ctrlKey || event.metaKey) && event.altKey && event.key.toLowerCase() === 'i';
    if (insert && mode === 'write' && !picker && !disabled) {
      event.preventDefault();
      open();
    }
  }

  function switchTab(event) {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const write = event.key === 'Home' || (event.key !== 'End' && mode === 'preview');
    setMode(write ? 'write' : 'preview');
    event.currentTarget.querySelectorAll('button')[write ? 0 : 1].focus();
  }

  function chooseTextStyle(event) {
    const value = event.target.value;
    const chain = editor.chain().focus();
    if (value === 'paragraph') chain.setParagraph().run();
    else chain.toggleHeading({ level: Number(value) }).run();
  }

  function openLinkEditor() {
    setLinkEditor({ error: '', href: editor.getAttributes('link').href ?? '' });
  }

  function saveLink(event) {
    event.preventDefault();
    const href = linkEditor.href.trim();
    if (!isApprovedEditorLink(href)) {
      setLinkEditor((current) => ({ ...current, error: 'Use an HTTP(S), mailto, or site-relative link.' }));
      return;
    }
    editor.chain().focus().extendMarkRange('link').setLink({ href }).run();
    setLinkEditor(undefined);
  }

  function removeLink() {
    editor.chain().focus().extendMarkRange('link').unsetLink().run();
    setLinkEditor(undefined);
  }

  if (!editor) return <p>Loading the editor…</p>;
  return (
    <div className="staff-news-editor" onKeyDown={shortcut}>
      <div className="staff-news-editor__mode-tabs" role="tablist" aria-label="Article view" onKeyDown={switchTab}>
        <button id={tabId + '-write'} tabIndex={mode === 'write' ? 0 : -1} aria-controls={tabId}
          aria-selected={mode === 'write'} onClick={() => setMode('write')} role="tab" type="button">Write</button>
        <button id={tabId + '-preview'} tabIndex={mode === 'preview' ? 0 : -1} aria-controls={tabId}
          aria-selected={mode === 'preview'} onClick={() => setMode('preview')} role="tab" type="button">Preview</button>
      </div>
      <div role="tabpanel" id={tabId} aria-labelledby={tabId + '-' + mode}>
        {mode === 'write' && <>
          <div className="staff-news-editor__toolbar" aria-label="Article formatting" role="toolbar">
            <button type="button" className="primary" aria-haspopup="dialog" aria-keyshortcuts="Control+Alt+i Meta+Alt+i"
              title="Insert media (Ctrl or Command + Alt + I)" disabled={disabled} onClick={() => open()}>+ Insert</button>
            <div aria-label="History" className="staff-news-editor__toolbar-group" role="group">
              <button disabled={disabled || !editor.can().undo()} onClick={() => editor.chain().focus().undo().run()} type="button">Undo</button>
              <button disabled={disabled || !editor.can().redo()} onClick={() => editor.chain().focus().redo().run()} type="button">Redo</button>
            </div>
            <div aria-label="Text style" className="staff-news-editor__toolbar-group" role="group">
              <label>Text style
                <select disabled={disabled} onChange={chooseTextStyle} value={editor.isActive('heading', { level: 2 }) ? '2' : editor.isActive('heading', { level: 3 }) ? '3' : editor.isActive('heading', { level: 4 }) ? '4' : 'paragraph'}>
                  <option value="paragraph">Paragraph</option>
                  <option value="2">Heading 2</option>
                  <option value="3">Heading 3</option>
                  <option value="4">Heading 4</option>
                </select>
              </label>
            </div>
            <div aria-label="Text formatting" className="staff-news-editor__toolbar-group" role="group">
              <button aria-pressed={editor.isActive('bold')} disabled={disabled} onClick={() => editor.chain().focus().toggleBold().run()} type="button">Bold</button>
              <button aria-pressed={editor.isActive('italic')} disabled={disabled} onClick={() => editor.chain().focus().toggleItalic().run()} type="button">Italic</button>
              <button aria-pressed={editor.isActive('strike')} disabled={disabled} onClick={() => editor.chain().focus().toggleStrike().run()} type="button">Strike</button>
              <button aria-pressed={editor.isActive('code')} disabled={disabled} onClick={() => editor.chain().focus().toggleCode().run()} type="button">Code</button>
            </div>
            <div aria-label="Blocks" className="staff-news-editor__toolbar-group" role="group">
              <button aria-pressed={editor.isActive('bulletList')} disabled={disabled} onClick={() => editor.chain().focus().toggleBulletList().run()} type="button">Bullets</button>
              <button aria-pressed={editor.isActive('orderedList')} disabled={disabled} onClick={() => editor.chain().focus().toggleOrderedList().run()} type="button">Numbered list</button>
              <button aria-pressed={editor.isActive('blockquote')} disabled={disabled} onClick={() => editor.chain().focus().toggleBlockquote().run()} type="button">Quote</button>
              <button disabled={disabled} onClick={() => editor.chain().focus().setHorizontalRule().run()} type="button">Divider</button>
            </div>
            <div aria-label="Links" className="staff-news-editor__toolbar-group" role="group">
              <button aria-pressed={editor.isActive('link')} disabled={disabled} onClick={openLinkEditor} type="button">Link</button>
              <button disabled={disabled || !editor.isActive('link')} onClick={removeLink} type="button">Remove link</button>
            </div>
          </div>
          {insertError && <p role="alert">{insertError}</p>}
          {linkEditor !== undefined && <form className="staff-news-editor__link-editor" onSubmit={saveLink}>
            <label>Link destination<input autoFocus onChange={(event) => setLinkEditor((current) => ({ ...current, href: event.target.value }))} placeholder="https://example.com or /projects/" type="text" value={linkEditor.href} /></label>
            {linkEditor.error && <p role="alert">{linkEditor.error}</p>}
            <button type="submit">Save link</button>
            <button onClick={removeLink} type="button">Remove link</button>
            <button onClick={() => setLinkEditor(undefined)} type="button">Cancel</button>
          </form>}
          <MediaContext.Provider value={{ assets, open, disabled }}>
            <EditorContent editor={editor} />
          </MediaContext.Provider>
          {picker && <NewsMediaPicker target={picker} editor={editor} assets={assets}
            onUpload={onUpload} onVideo={onVideo} onClose={() => {
              setPicker(undefined);
              editor.commands.focus(undefined, { scrollIntoView: false });
            }} />}
        </>}
        {mode === 'preview' && <StaffNewsDocumentPreview assets={assets} document={previewDocument} />}
      </div>
    </div>
  );
}

function isApprovedEditorLink(value) {
  try {
    const url = new URL(value, 'https://bigfootds.com');
    return url.protocol === 'http:' || url.protocol === 'https:' || url.protocol === 'mailto:';
  } catch {
    return false;
  }
}
