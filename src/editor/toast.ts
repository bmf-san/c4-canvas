import { h } from './dom';

let container: HTMLElement | null = null;

export function toast(message: string, kind: 'info' | 'error' = 'info'): void {
  if (!container) {
    container = h('div', { class: 'toasts', attrs: { role: 'status', 'aria-live': 'polite' } });
    document.body.append(container);
  }
  const item = h('div', { class: `toast ${kind}`, text: message });
  container.append(item);
  const remove = (): void => {
    item.classList.add('leaving');
    setTimeout(() => item.remove(), 200);
  };
  setTimeout(remove, kind === 'error' ? 6000 : 3500);
  item.addEventListener('click', remove);
}
