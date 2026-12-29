import { useEffect, useState } from 'react';
import NewsImageGallery from './NewsImageGallery.jsx';
import RichNewsText from './RichNewsText.jsx';
import { newsCover, readNewsArticle } from '../lib/public-news.mjs';
import { createNewsMediaDeliveryUrl } from '../lib/news-rich-document.mjs';
import { loadPublicDirectory } from '../lib/public-project-directory.mjs';
import { indexProjects, newsProjectIndex, pageProjectId } from '../lib/event-project-options.mjs';
import { localiseTime } from '../lib/public-time.mjs';
import { interfaceText } from '../lib/interface-text.mjs';

function label(key) {
  const { text, locale } = interfaceText(key);
  return <span lang={locale}>{text}</span>;
}

/** Only accepts the validated document tree. Never interpret a service string as HTML. */
function RichNode({ node, media }) {
  const source = id => createNewsMediaDeliveryUrl(media, id);
  const children = () => node.content.map((item, i) => <RichNode key={i} node={item} media={media} />);
  switch (node.type) {
    case 'text': return <RichNewsText {...node} />;
    case 'paragraph': return <p>{children()}</p>;
    case 'heading': {
      const Heading = 'h' + node.attrs.level;
      return <Heading>{children()}</Heading>;
    }
    case 'bulletList': return <ul>{children()}</ul>;
    case 'orderedList': return <ol start={node.attrs?.start}>{children()}</ol>;
    case 'listItem': return <li>{children()}</li>;
    case 'blockquote': return <blockquote>{children()}</blockquote>;
    case 'horizontalRule': return <hr />;
    case 'image': {
      const url = source(node.attrs.assetId);
      return <figure className="news-image">
        <a href={url}><img alt={node.attrs.alt} loading="lazy" src={url} /></a>
        {node.attrs.caption && <figcaption>{node.attrs.caption}</figcaption>}
      </figure>;
    }
    case 'imageGallery':
      return <NewsImageGallery images={node.content.map(({ attrs }) => ({
        alt: attrs.alt, caption: attrs.caption, src: source(attrs.assetId)
      }))} layout={node.attrs.layout} />;
    case 'youtube': {
      const params = new URLSearchParams({ modestbranding: '1', rel: '0' });
      if (node.attrs.startAt !== undefined) params.set('start', node.attrs.startAt);
      return <iframe title={interfaceText('news.video').text} loading="lazy" allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
        src={'https://www.youtube-nocookie.com/embed/' + node.attrs.videoId + '?' + params} />;
    }
    default: return null;
  }
}

/** A fixed Pages route. Refetch on history restoration and discard superseded reads. */
export default function NewsArticle({ defaults, pages }) {
  const [article, setArticle] = useState();
  const [directory, setDirectory] = useState(() => indexProjects(defaults));
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let controller;
    const title = document.title;
    function clear() {
      controller?.abort();
      setArticle(undefined);
      setFailed(false);
      document.title = title;
    }
    async function load() {
      clear();
      controller = new AbortController();
      const { signal } = controller;
      const ids = new URLSearchParams(location.search).getAll('id');
      try {
        const result = ids.length === 1 ? await readNewsArticle({
          apiBaseUrl: import.meta.env.PUBLIC_MS_NEWS_BASE_URL, id: ids[0], signal
        }) : null;
        if (signal.aborted) return;
        setArticle(result);
        if (!result) return;
        document.title = result.post.content.title + ' | BigfootDS';
        if (result.post.id !== ids[0]) history.replaceState(null, '', '/news/article/?id=' + result.post.id);
        void loadPublicDirectory(import.meta.env.PUBLIC_MS_LIVEOPSCONFIG_BASE_URL, defaults, signal)
          .then(current => { if (!signal.aborted) setDirectory(newsProjectIndex(current, defaults)); });
      } catch {
        if (!signal.aborted) setFailed(true);
      }
    }
    const restore = event => { if (event.persisted) void load(); };
    window.addEventListener('pagehide', clear);
    window.addEventListener('pageshow', restore);
    void load();
    return () => {
      controller?.abort();
      window.removeEventListener('pagehide', clear);
      window.removeEventListener('pageshow', restore);
    };
  }, [defaults]);
  const all = <a href="/news/">{label('home.allnews')}</a>;
  if (failed || article === null) return <section role="status">
    <h1>{label(failed ? 'reset.service' : 'page.unavailable')}</h1>{all}
  </section>;
  if (!article) return <p role="status">{label('eventdetail.check')}</p>;
  const { post, mediaDeliveryBaseUrl: media } = article;
  const { content } = post;
  const title = directory.label(post.projectId);
  const project = pages.find(id => pageProjectId(id) === directory.canonical(post.projectId));
  return <article id="details">
    <header className="reading-bar">
      <img src={newsCover(post, media)} alt="" />
      <div>
        <h1 lang={content.locale}>{content.title}</h1>
        <div className="meta">{title} · {[...new Set([post.category, ...post.tags])].join(' · ')}</div>
        <div className="published"><time dateTime={post.publishAt} ref={node => { if (node) localiseTime(node); }} /></div>
      </div>
    </header>
    <div className="reading"><div className="prose">
      <section lang={content.locale} data-news-language={content.locale}>
        {content.document ? content.document.content.map((node, i) =>
          <RichNode key={i} node={node} media={media} />) : <div className="news-body">{content.body}</div>}
      </section>
      <nav className="actions" aria-label={interfaceText('news.related').text}>
        {project && <a href={'/projects/' + project + '/'}>{interfaceText('news.see').text.replace('{project}', () => title)}</a>}
        {all}
      </nav>
    </div></div>
  </article>;
}
