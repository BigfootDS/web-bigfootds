import { useEffect, useMemo, useRef, useState } from 'react';
import { InterfaceText, InterfaceMessage } from './InterfaceText.jsx';
import { interfaceText } from '../lib/interface-text.mjs';
import Lightbox from 'yet-another-react-lightbox';
import Fullscreen from 'yet-another-react-lightbox/plugins/fullscreen';
import Thumbnails from 'yet-another-react-lightbox/plugins/thumbnails';
import Zoom from 'yet-another-react-lightbox/plugins/zoom';
import 'yet-another-react-lightbox/styles.css';
import 'yet-another-react-lightbox/plugins/thumbnails.css';
import '../styles/news-image-gallery.css';

/**
 * Keep every image linked until hydration. Closing the overlay returns to
 * the same article control and leaves the last viewed carousel image selected.
 * @param {{ images: readonly { alt: string, caption?: string, src: string }[], layout: 'carousel' | 'grid' }} props
 */
export default function NewsImageGallery({ images, layout }) {
	const [index, setIndex] = useState(0);
	const [open, setOpen] = useState(false);
	const [ready, setReady] = useState(false);
	const [narrow, setNarrow] = useState(false);
	const opener = useRef(null);
	const slides = useMemo(() => images.map(({ alt, src }) => ({ alt, src })), [images]);
	const carousel = layout === 'carousel' && ready;

	useEffect(() => {
		if (typeof window.matchMedia !== 'function') return;
		const mobile = window.matchMedia('(width < 46rem)');
		const update = () => setNarrow(mobile.matches);
		update();
		setReady(true);
		mobile.addEventListener('change', update);
		return () => mobile.removeEventListener('change', update);
	}, []);

	function enlarge(event, imageIndex) {
		event.preventDefault();
		opener.current = event.currentTarget;
		setIndex(imageIndex);
		setOpen(true);
	}

	return (
		<section className={'news-image-gallery news-image-gallery--' + layout} aria-label={ready ? interfaceText('gallery.article-image-gallery').text : 'Article image gallery'}>
			<div className="news-image-gallery__items">
				{images.map((image, imageIndex) => (
					<figure className="news-image-gallery__item" hidden={carousel && imageIndex !== index} key={imageIndex}>
						<a href={image.src} onClick={(event) => enlarge(event, imageIndex)}>
							<img alt={image.alt} loading="lazy" src={image.src} />
						</a>
						{image.caption && <figcaption>{image.caption}</figcaption>}
					</figure>
				))}
			</div>
			{carousel && <div className="actions">
				<button type="button" onClick={() => setIndex((index + images.length - 1) % images.length)}><InterfaceMessage text="Previous" /></button>
				<span aria-live="polite"><InterfaceText id="gallery.counter" values={{ index: index + 1, count: images.length }} /></span>
				<button type="button" className="primary" onClick={event => enlarge(event, index)}><InterfaceMessage text="Enlarge" /></button>
				<button type="button" onClick={() => setIndex((index + 1) % images.length)}><InterfaceMessage text="Next" /></button>
			</div>}
			<Lightbox
				close={() => setOpen(false)}
				fullscreen={{ auto: false }}
				index={index}
				open={open}
				on={{
					view: ({ index }) => setIndex(index),
					exited: () => {
						const target = opener.current;
						if (carousel && target?.closest('figure')) {
							target.closest('section').querySelector('figure:not([hidden]) a')?.focus({ preventScroll: true });
						} else target?.focus({ preventScroll: true });
					}
				}}
				plugins={narrow ? [Zoom] : [Fullscreen, Thumbnails, Zoom]}
				slides={slides}
			/>
		</section>
	);
}
