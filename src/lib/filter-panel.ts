import { interfaceText, setInterfaceText } from './interface-text.mjs';

/**
 * Keep draft controls separate from applied URL filters. Dismissing the
 * panel never submits a draft. Chip removal starts from the applied state.
 */
export function filterPanel(form: HTMLFormElement, clear: HTMLAnchorElement, apply: (params: URLSearchParams) => void) {
	const toggle = document.querySelector<HTMLButtonElement>('[data-search]')!;
	const close = form.querySelector<HTMLButtonElement>('[data-close]')!;
	toggle.hidden = false;
	toggle.setAttribute('aria-controls', form.id);
	toggle.setAttribute('aria-expanded', 'false');
	function show(open: boolean) {
		form.hidden = !open;
		toggle.setAttribute('aria-expanded', String(open));
		setInterfaceText(toggle, open ? 'discovery.close' : 'events.search');
		if (open) form.querySelector('input')?.focus();
		else toggle.focus();
	}
	toggle.onclick = () => show(form.hidden);
	close.onclick = () => show(false);
	form.addEventListener('keydown', event => {
		if (event.key === 'Escape') show(false);
	});
	clear.addEventListener('click', () => toggle.focus());
	return (params: URLSearchParams) => {
		clear.parentElement!.querySelectorAll('button').forEach(button => button.remove());
		clear.hidden = !params.size;
		for (const [field, value] of params) {
			const control = form.elements.namedItem(field);
			const label = control instanceof HTMLSelectElement
				? [...control.options].find(option => option.value === value)?.text ?? value
				: value;
			const chip = document.createElement('button');
			chip.type = 'button';
			chip.textContent = label + ' ×';
			const remove = interfaceText('filters.remove');
			chip.lang = remove.locale;
			const fieldLabel = control instanceof HTMLInputElement || control instanceof HTMLSelectElement
				? control.labels?.[0]?.textContent?.trim() : undefined;
			const accessible = remove.locale.startsWith('en')
				? 'Remove ' + (field === 'q' ? 'search' : field) + ' filter ' + label
				: remove.text.replace('{value}', () => fieldLabel ? fieldLabel + ' · ' + label : label);
			chip.setAttribute('aria-label', accessible);
			chip.onclick = () => {
				const next = new URLSearchParams(params);
				next.delete(field);
				apply(next);
				(clear.parentElement!.querySelector('button') ?? toggle).focus();
			};
			clear.before(chip);
		}
	};
}
