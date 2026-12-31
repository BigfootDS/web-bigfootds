import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { NodeViewWrapper, ReactNodeViewRenderer } from '@tiptap/react';
import { NewsImage, NewsImageGallery } from '../lib/news-editor-extensions.mjs';

/** The document carries only verified IDs. The view reads ephemeral previews from the current editor. */
export const MediaContext = createContext(null);

function MediaBlock({ node, getPos, selected }) {
  const { assets, open, disabled } = useContext(MediaContext);
  const gallery = node.type.name === 'imageGallery';
  const images = gallery ? node.toJSON().content : [node];
  return (
    <NodeViewWrapper className={'staff-news-block' + (selected ? ' is-selected' : '')} contentEditable={false}>
      <button type="button" disabled={disabled} onClick={() => open(getPos())}
        aria-label={gallery ? 'Edit ' + node.attrs.layout + ' with ' + images.length + ' images' : 'Edit image ' + node.attrs.alt}>
        <span>{gallery ? (node.attrs.layout === 'grid' ? 'Gallery' : 'Carousel') : 'Image'} · {disabled ? 'Read only' : 'Edit block'}</span>
        <span className="staff-news-block__images">
          {images.map(({ attrs }, index) => {
            const src = assets.find(asset => asset.assetId === attrs.assetId)?.previewUrl;
            return <span key={index}>
              {src ? <img src={src} alt={attrs.alt} /> : <span>{attrs.alt}</span>}
              {attrs.caption && <small>{attrs.caption}</small>}
            </span>;
          })}
        </span>
      </button>
    </NodeViewWrapper>
  );
}

/** Treat a gallery as one selectable block. The picker owns edits to its image children. */
export const editableMedia = [NewsImage, NewsImageGallery].map(extension => extension.extend({
  atom: true,
  addNodeView() {
    return ReactNodeViewRenderer(MediaBlock);
  }
}));

/** Include the images in re-opened translations without putting preview URLs into the editor document. */
export function articleImages(content) {
  return content.flatMap(entry => entry.document.content.flatMap(node => {
    if (node.type === 'image') return [node.attrs];
    if (node.type === 'imageGallery') return node.content.map(image => image.attrs);
    return [];
  }));
}

const kinds = { image: 'Image', grid: 'Gallery', carousel: 'Carousel' };

function cleanImage(asset) {
  const caption = asset.caption?.trim();
  return {
    type: 'image',
    attrs: { assetId: asset.assetId, alt: asset.alt.trim(), ...(caption ? { caption } : {}) }
  };
}

/**
 * Capture a position and document identity before the modal takes focus. Reject stale insertions.
 * A move swaps whole neighbouring blocks in one undoable transaction, preserving inline marks.
 */
export function applyMediaChange(editor, target, operation, value) {
  const { pos, doc } = target;
  if (editor.isDestroyed || !editor.isEditable || editor.state.doc !== doc) return false;
  const chain = editor.chain();
  if (!target.block) {
    return chain.insertContentAt(pos, value).run();
  }
  const end = pos + target.block.nodeSize;
  if (operation === 'remove') {
    return chain.deleteRange({ from: pos, to: end }).run();
  }
  if (operation === 'apply') {
    return chain.insertContentAt({ from: pos, to: end }, value).setNodeSelection(pos).run();
  }
  const before = operation === 'earlier';
  const neighbour = before ? doc.resolve(pos).nodeBefore : doc.resolve(end).nodeAfter;
  if (!neighbour) return false;
  const next = before ? pos - neighbour.nodeSize : pos + neighbour.nodeSize;
  const from = before ? next : pos;
  const to = before ? end : end + neighbour.nodeSize;
  const updated = editor.schema.nodeFromJSON(value);
  const ordered = before ? [updated, neighbour] : [neighbour, updated];
  return chain.command(({ tr }) => {
    tr.replaceWith(from, to, ordered);
    return true;
  }).setNodeSelection(next).run();
}

/** Keep edits in a disposable draft until the writer applies the block. */
export function NewsMediaPicker({ editor, target, assets, onUpload, onVideo, onClose }) {
  const { block, pos, doc } = target;
  const [kind, setKind] = useState(block?.attrs.layout ?? 'image');
  const [items, setItems] = useState(() => {
    if (!block) return [];
    return block.type.name === 'image' ? [block.attrs] : block.toJSON().content.map(image => image.attrs);
  });
  const [message, setMessage] = useState('');
  const [uploading, setUploading] = useState(false);
  const modal = useRef();
  const available = assets.filter(asset => !items.some(item => item.assetId === asset.assetId));
  const valid = (kind === 'image' ? items.length === 1 : items.length >= 2 && items.length <= 12)
    && items.every(item => item.alt?.trim() && item.alt.trim().length <= 300 && (item.caption?.length ?? 0) <= 600);

  useEffect(() => {
    const dialog = modal.current;
    dialog.showModal();
    return () => { if (dialog.open) dialog.close?.(); };
  }, []);

  function choose(asset) {
    setItems(current => kind === 'image' ? [asset] : [...current, asset]);
  }

  async function upload(event) {
    event.preventDefault();
    if (uploading) return;
    setUploading(true);
    setMessage('Uploading and verifying the image…');
    try {
      const asset = await onUpload(event.currentTarget);
      if (!asset) return;
      choose(asset);
      setMessage(asset.previewUrl ? 'Image verified and selected.' : 'Image verified. Temporary image preview unavailable.');
    } catch (error) {
      setMessage(error.kind === 'validation' ? 'Choose a JPEG, PNG or WebP up to 10 MiB and enter alt text.'
        : 'Upload failed. Check the image and your sign-in before trying again.');
    } finally {
      setUploading(false);
    }
  }

  function move(index, step) {
    const next = [...items];
    [next[index], next[index + step]] = [next[index + step], next[index]];
    setItems(next);
  }

  function apply(operation, video) {
    const content = items.map(cleanImage);
    const value = video ?? (kind === 'image' ? content[0] : { type: 'imageGallery', attrs: { layout: kind }, content });
    if (applyMediaChange(editor, target, operation, value)) onClose();
    else setMessage('The article changed. Close this window and choose the insertion point again.');
  }

  const noun = kind === 'grid' ? 'gallery' : kind;
  return (
    <dialog className="staff-news-picker" ref={modal} aria-labelledby="media-heading" onCancel={event => { event.preventDefault(); onClose(); }}>
      <div className="staff-news__heading-row">
        <h2 id="media-heading">{block ? 'Edit media' : 'Insert at cursor'}</h2>
        <button type="button" onClick={onClose}>Cancel</button>
      </div>
      <fieldset className="staff-news__fieldset" disabled={uploading}>
        <div className="actions" role="group" aria-label="Layout">
          {Object.entries(kinds).map(([key, name]) => (
            <button key={key} aria-pressed={key === kind} type="button" disabled={key === 'image' && items.length > 1}
              onClick={() => { setMessage(''); setKind(key); }}>{name}</button>
          ))}
          {!block && onVideo && <button type="button" aria-pressed={kind === 'video'} onClick={() => { setMessage(''); setKind('video'); }}>YouTube</button>}
        </div>
        <p role="status">{message}</p>
        {kind === 'video' ? (
          <form onSubmit={event => {
            event.preventDefault();
            const video = onVideo(new FormData(event.currentTarget));
            if (video) apply('apply', video);
            else setMessage('Use a YouTube URL or ID and a start time from 0 to 86400 seconds.');
          }}>
            <label>YouTube URL or video ID<input name="video" required /></label>
            <label>Start time in seconds (optional)<input name="startAt" inputMode="numeric" /></label>
            <button type="submit" className="primary">Insert YouTube video</button>
          </form>
        ) : <>
          <p>Uploading selects an image in this tab. Choose <strong>{block ? 'Apply changes' : 'Insert ' + noun}</strong> and then <strong>Save draft</strong> to keep it in the article. The first image in the article doubles as its banner and News card image.</p>
          {kind !== 'image' && <p>Choose two to twelve images. To return to a single image, remove the others first.</p>}
          {available.length > 0 && <div className="actions" role="group" aria-label="Verified images">
            {available.map(asset => <button key={asset.assetId} type="button" disabled={items.length >= 12} onClick={() => choose(asset)}>
              {asset.previewUrl && <img src={asset.previewUrl} alt="" />} {asset.alt}
            </button>)}
          </div>}
          {onUpload && items.length < 12 && <form onSubmit={upload} className="staff-news-picker__upload">
            <label>Image file<input name="image" accept="image/jpeg,image/png,image/webp" type="file" required /></label>
            <label>Alt text<input name="alt" maxLength="300" required /></label>
            <label>Caption (optional)<input name="caption" maxLength="600" /></label>
            <button type="submit">{uploading ? 'Uploading…' : 'Upload and verify image'}</button>
          </form>}
          {items.map((item, index) => {
            const preview = assets.find(asset => asset.assetId === item.assetId)?.previewUrl;
            const change = (key, next) => setItems(items.map((entry, i) => i === index ? { ...item, [key]: next } : entry));
            return <div className="staff-news-picker__row" key={item.assetId + '-' + index}>
              {preview ? <img alt={item.alt} src={preview} /> : <span>Verified image {index + 1}</span>}
              <label>Alt text {index + 1}<input value={item.alt} maxLength={300} onChange={e => change('alt', e.target.value)} /></label>
              <label>Caption {index + 1}<input value={item.caption ?? ''} maxLength={600} onChange={e => change('caption', e.target.value)} /></label>
              <div className="actions">
                {index > 0 && <button type="button" onClick={() => move(index, -1)}>Move up</button>}
                {index + 1 < items.length && <button type="button" onClick={() => move(index, 1)}>Move down</button>}
                <button type="button" onClick={() => { setMessage(''); setItems(items.filter((_, i) => i !== index)); }}>Remove</button>
              </div>
            </div>;
          })}
          <div className="actions staff-news-picker__apply">
            <button type="button" className="primary" disabled={!valid} onClick={() => apply('apply')}>
              {block ? 'Apply changes' : 'Insert ' + noun}
            </button>
            {items.length > 0 && <span>{items.length} selected</span>}
          </div>
          {block && <div className="actions">
              <button type="button" disabled={!valid || pos === 0} onClick={() => apply('earlier')}>Move block earlier</button>
              <button type="button" disabled={!valid || pos + block.nodeSize === doc.content.size} onClick={() => apply('later')}>Move block later</button>
              <button type="button" onClick={() => apply('remove')}>Remove block</button>
          </div>}
        </>}
      </fieldset>
    </dialog>
  );
}
