import { newsCover, readNewsListing } from './public-news.mjs';
import { setInterfaceText } from './interface-text.mjs';
import { localiseTime } from './public-time.mjs';
import { selectLatestNews } from './home-discovery.mjs';

function cardElement(tag, className, parent) {
  const element = document.createElement(tag);
  element.className = className;
  parent.append(element);
  return element;
}

/** Service strings are plain text. Media URLs come from the configured public route. */
export function newsCard(post, media, heading) {
  const item = document.createElement('li');
  item.dataset.newsId = post.id;
  const card = cardElement('article', 'card', item);
  const image = cardElement('div', 'card-image', card);
  const missing = cardElement('span', '', image);
  missing.setAttribute('aria-hidden', 'true');
  setInterfaceText(missing, 'page.noimage');
  for (const className of ['backdrop', '']) {
    const img = cardElement('img', className, image);
    img.alt = '';
    img.loading = 'lazy';
    img.onerror = () => img.remove();
    img.src = newsCover(post, media);
  }
  const copy = cardElement('div', 'card-copy', card);
  const time = cardElement('time', '', cardElement('div', 'meta', copy));
  time.dateTime = post.publishAt;
  localiseTime(time);
  const a = cardElement('a', '', cardElement(heading, '', copy));
  a.href = '/news/article/?id=' + post.id;
  a.lang = post.content.locale;
  a.textContent = post.content.title;
  const p = cardElement('p', '', copy);
  p.lang = post.content.locale;
  p.textContent = post.content.summary;
  return item;
}

/**
 * Refresh restored tabs too. Never show the previous visit's stories during an outage.
 * @param {HTMLElement} status
 * @param {() => void} reset
 * @param {(posts: import('./public-news.mjs').PublicNewsPost[], media: string) => void} show
 * @param {boolean} home
 */
export function onNewsVisit(status, reset, show, home = false) {
  let active;
  function clear() {
    active?.abort();
    reset();
    status.hidden = false;
    setInterfaceText(status, 'eventdetail.check');
  }
  async function load() {
    clear();
    active = new AbortController();
    const { signal } = active;
    try {
      const { posts, mediaDeliveryBaseUrl } = await readNewsListing({
        apiBaseUrl: import.meta.env.PUBLIC_MS_NEWS_BASE_URL, signal, home
      });
      if (signal.aborted) return;
      show(home ? selectLatestNews(posts) : posts, mediaDeliveryBaseUrl);
      status.hidden = true;
    } catch {
      if (signal.aborted) return;
      reset();
      setInterfaceText(status, 'reset.service');
      status.hidden = false;
    }
  }
  window.addEventListener('pagehide', clear);
  window.addEventListener('pageshow', event => { if (event.persisted) void load(); });
  void load();
}
