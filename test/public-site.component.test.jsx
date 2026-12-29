import { render, screen, fireEvent } from '@testing-library/react';
import { expect, test, vi } from 'vitest';
import { filterPanel } from '../src/lib/filter-panel.ts';
import { eventDates, localiseTime } from '../src/lib/public-time.mjs';
import NewsImageGallery from '../src/components/NewsImageGallery.jsx';
import { saveDiscoveryPreferences } from '../src/lib/discovery-preferences.mjs';

test('translated filter buttons handle a literal query without creating markup', () => {
  saveDiscoveryPreferences('ja-JP', 'CA');
  const { container } = render(<>
    <button data-search="" hidden>Search</button>
    <form id="filters" hidden><label>検索<input name="q" /></label><button data-close="">閉じる</button></form>
    <div><a href="/news/">リセット</a></div>
  </>);
  const apply = vi.fn();
  const chips = filterPanel(container.querySelector('form'), screen.getByRole('link'), apply);
  chips(new URLSearchParams({ q: '$& <img>' }));
  const button = screen.getByRole('button', { name: '「検索 · $& <img>」の絞り込みを解除' });
  expect(button.lang).toBe('ja');
  expect(container.querySelector('img')).toBeNull();
  fireEvent.click(button);
  expect(apply.mock.calls[0][0].has('q')).toBe(false);
});

test('closing a draft keeps applied chips and removing one chip does not submit the draft', () => {
  const { container } = render(<>
    <button data-search="" hidden>Search</button>
    <form id="filters" hidden>
      <input name="q" aria-label="Search for" />
      <select name="project"><option value="garden">Garden Game</option></select>
      <button type="button" data-close="">Close filters</button>
    </form>
    <div><a href="/news/">Clear all</a></div>
  </>);
  const apply = vi.fn();
  const form = container.querySelector('form');
  const chips = filterPanel(form, screen.getByRole('link'), apply);
  chips(new URLSearchParams('project=garden&q=bees'));
  const search = screen.getByRole('button', { name: 'Search' });
  fireEvent.click(search);
  const input = screen.getByRole('textbox');
  expect(document.activeElement).toBe(input);
  fireEvent.change(input, { target: { value: 'draft' } });
  fireEvent.keyDown(input, { key: 'Escape' });
  expect(form.hidden).toBe(true);
  expect(document.activeElement).toBe(search);
  expect(apply).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Remove project filter Garden Game' }));
  expect(apply.mock.calls[0][0].toString()).toBe('q=bees');
  chips(new URLSearchParams());
  expect(screen.queryByRole('link')).toBeNull();
  expect(screen.getAllByRole('button')).toHaveLength(1);
});

test('UTC is available by keyboard and tap, and focus leaving the time hides it', () => {
  const { container } = render(<time dateTime="2026-12-17T22:00:00Z" />);
  const time = container.querySelector('time');
  localiseTime(time);
  const button = screen.getByRole('button');
  const hint = screen.getByText(/22:00 UTC/);
  expect(hint.hidden).toBe(true);
  button.focus();
  expect(hint.hidden).toBe(false);
  fireEvent.keyDown(button, { key: 'Escape' });
  expect(hint.hidden).toBe(true);
  fireEvent.click(button);
  expect(hint.hidden).toBe(false);
  button.blur();
  expect(hint.hidden).toBe(true);
  expect(time.dateTime).toBe('2026-12-17T22:00:00Z');
});

test('carousel wraps at either end, keeping the caption and ordinary link with the selected image', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  const images = [{ alt: 'Garden', src: '/one', caption: 'Flowers' }, { alt: 'Hive', src: '/two', caption: 'Honey' }];
  render(<NewsImageGallery images={images} layout="carousel" />);
  expect(screen.getByRole('link').getAttribute('href')).toBe('/one');
  fireEvent.click(screen.getByRole('button', { name: 'Previous' }));
  expect(screen.getByRole('link').getAttribute('href')).toBe('/two');
  expect(screen.getByText('Honey').closest('figure').hidden).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: 'Next' }));
  expect(screen.getByRole('img').alt).toBe('Garden');
});

test('Event subtitles skip an unknown end and each instant has its own UTC disclosure', () => {
  const event = { startsAt: '2026-12-17T22:00:00.000Z' };
  const { container } = render(<div />);
  const target = container.firstElementChild;
  target.append(eventDates(event));
  expect(container.querySelectorAll('time')).toHaveLength(1);
  expect(container.textContent).not.toContain('Ends');
  target.replaceChildren(eventDates({ ...event, endsAt: '2026-12-20T23:00:00.000Z' }));
  const [start, end] = screen.getAllByRole('button');
  start.focus();
  end.focus();
  expect(start.getAttribute('aria-expanded')).toBe('false');
  expect(end.getAttribute('aria-expanded')).toBe('true');
});
