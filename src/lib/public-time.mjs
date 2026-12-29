const calendar = { day: 'numeric', month: 'short', year: 'numeric' };

/** Calendar dates belong to the published day, even west of UTC. */
export function calendarDate(date) {
  return new Intl.DateTimeFormat('en-AU', { ...calendar, timeZone: 'UTC' }).format(date);
}

/** Format the same instant for the browser and for a UTC fallback. */
export function instantLabels(date, locale = undefined, timeZone = undefined) {
  const options = { ...calendar, hour: 'numeric', minute: '2-digit', timeZoneName: 'short' };
  return {
    local: new Intl.DateTimeFormat(locale, { ...options, timeZone }).format(date),
    utc: new Intl.DateTimeFormat('en-AU', { ...options, hourCycle: 'h23', timeZone: 'UTC' }).format(date)
  };
}

/** Upgrade a UTC time in place, including timestamps inserted by live Event searches. */
export function localiseTime(time) {
  const { local, utc } = instantLabels(new Date(time.dateTime));
  const button = document.createElement('button');
  button.className = 'local-time';
  button.type = 'button';
  button.textContent = local;
  button.setAttribute('aria-expanded', 'false');
  const hint = document.createElement('span');
  hint.className = 'utc-time';
  hint.textContent = utc;
  hint.hidden = true;
  hint.setAttribute('role', 'status');
  time.replaceChildren(button, hint);
  const reveal = (open) => {
    hint.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
  };
  let dismiss = false;
  button.addEventListener('pointerdown', (event) => {
    dismiss = event.pointerType === 'touch' && !hint.hidden;
  });
  button.addEventListener('pointerenter', (event) => {
    if (event.pointerType === 'mouse') reveal(true);
  });
  button.addEventListener('pointerleave', () => {
    if (document.activeElement !== button) reveal(false);
  });
  button.addEventListener('focus', () => reveal(true));
  button.addEventListener('blur', () => reveal(false));
  button.addEventListener('click', () => {
    reveal(!dismiss);
    dismiss = false;
  });
  button.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') reveal(false);
  });
}

/** Build the start and optional end lines from validated public Event data. */
export function eventDates(event, labels = ['Starts', 'Ends']) {
  const dates = document.createDocumentFragment();
  for (const [label, value] of [[labels[0], event.startsAt], [labels[1], event.endsAt]]) {
    if (!value) continue;
    const line = document.createElement('div');
    const time = document.createElement('time');
    time.dateTime = value;
    localiseTime(time);
    line.append(label + ' ', time);
    dates.append(line);
  }
  return dates;
}
