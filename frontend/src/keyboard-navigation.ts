import { useEffect, useRef } from 'react';
import { type MatchedRoute, router } from './router';
import { score } from './spatial';

const selector = 'a[href],button,input,select,textarea,[tabindex="0"],[role="tab"]';
function visible(el: HTMLElement) {
  return (
    !el.closest(':disabled,.disabled,[aria-disabled=true],[inert],[hidden]') &&
    el.getClientRects().length > 0 &&
    getComputedStyle(el).visibility === 'visible'
  );
}
function identity(el: HTMLElement) {
  return [
    el.closest('.overflow-auto,.tab-pane')?.id,
    el.dataset.focusKey ||
      el.id ||
      (el.getAttribute('href') !== '#' && el.getAttribute('href')) ||
      el.textContent?.trim() ||
      el.querySelector('title')?.textContent,
  ].join('/');
}
function focus(el?: HTMLElement) {
  if (!el) return;
  el.focus({ preventScroll: true });
  if (el.closest('#navbar')) return;
  el.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
}

type Props = { route: MatchedRoute; search: string; closeSearch: () => void };
export function KeyboardNavigation(props: Props) {
  const close = useRef(props.closeSearch);
  close.current = props.closeSearch;
  const { route, search } = props;
  useEffect(() => {
    document.body.classList.add('keyboard-nav');
    const page = document.querySelector<HTMLElement>('#page-content') ?? document.body;
    let pending = (route.state?.search || '') === search ? route.state?.focusKey : undefined;
    let last: HTMLElement | undefined;
    let lastContent: HTMLElement | undefined;
    let layer: HTMLElement | null = null;
    let trigger: HTMLElement | undefined;
    let form = false;
    let formTrigger: string | undefined;
    let fresh = true;
    let frame = 0;
    let previousIndex = 0;
    let cached: HTMLElement[] | undefined;
    function invalidate() {
      cached = undefined;
    }
    const overlay = () =>
      document.querySelector<HTMLElement>('.dropdown-menu.show,.offcanvas.show,.offcanvas.showing,.modal.show');
    function targets(root: ParentNode) {
      cached ??= Array.from(document.querySelectorAll<HTMLElement>(selector)).filter(visible);
      return root === document ? cached : cached.filter((el) => root.contains(el));
    }
    function refresh() {
      const next = overlay();
      if (next !== layer) {
        const previous = layer;
        layer = next;
        if (next) {
          trigger = previous ? trigger : last;
          focus(targets(next)[0]);
          return;
        }
        if (trigger?.isConnected) {
          focus(trigger);
          trigger = undefined;
        }
      }
      if (layer) {
        if (!layer.contains(document.activeElement)) focus(targets(layer)[0]);
        return;
      }
      const editing = !!page.querySelector('[data-cancel]');
      if (editing !== form) {
        form = editing;
        if (form) formTrigger = trigger ? identity(trigger) : last && identity(last);
        pending = form ? undefined : formTrigger;
        fresh = true;
      }
      if (
        !fresh &&
        !pending &&
        document.activeElement !== document.body &&
        visible(document.activeElement as HTMLElement)
      )
        return;
      const list = targets(page);
      const restored = pending && list.find((el) => identity(el) === pending);
      if (restored) pending = undefined;
      const first =
        list.find((el) => el.hasAttribute('data-initial-focus')) ||
        list.find((el) => el.dataset.focusKey || el.matches('.actions a,input')) ||
        list[0];
      if (
        restored ||
        fresh ||
        document.activeElement === document.body ||
        !visible(document.activeElement as HTMLElement)
      ) {
        focus(
          restored ||
            (!fresh && list[Math.min(previousIndex, list.length - 1)]) ||
            first ||
            document.querySelector<HTMLElement>('#navbar a.active') ||
            undefined,
        );
        fresh = !first;
      }
    }
    function schedule() {
      invalidate();
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(refresh);
    }
    function remember(e: Event) {
      if (
        e.target instanceof HTMLElement &&
        e.target.matches(selector) &&
        !e.target.closest('.offcanvas,.dropdown-menu,.modal')
      ) {
        last = e.target;
        if (page.contains(last)) lastContent = last;
      }
    }
    function save(e: MouseEvent) {
      const el = (e.target as Element).closest<HTMLElement>(selector);
      if (!el) return;
      const link = el.getAttribute('href');
      if (
        link?.startsWith('#/') &&
        el.closest('#navbar,.offcanvas') &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.shiftKey &&
        !e.altKey
      ) {
        e.preventDefault();
        if (lastContent) history.replaceState({ ...history.state, focusKey: identity(lastContent) }, '');
        router.navigateTo(link);
        return;
      }
      if (overlay()) return;
      if (!page.contains(el)) return;
      last = el;
      history.replaceState({ ...history.state, focusKey: identity(el) }, '');
    }
    function keydown(e: KeyboardEvent) {
      if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing || e.defaultPrevented) return;
      const el = document.activeElement as HTMLElement;
      const key = e.key;
      const input = el.matches('input:not([type=radio],[type=checkbox]),textarea,select') || el.isContentEditable;
      const back =
        key === 'Backspace' || [key, e.code].some((k) => k?.toLowerCase().replace('_', '') === 'browserback');
      const modal = overlay();
      if (back) {
        if (input && key === 'Backspace') return;
        e.preventDefault();
        if (e.repeat) return;
        const cancel = page.querySelector<HTMLElement>('[data-cancel]');
        if (modal?.matches('.dropdown-menu'))
          modal.parentElement?.querySelector<HTMLElement>('[aria-expanded=true],a,button')?.click();
        else if (modal) modal.querySelector<HTMLElement>('.btn-close')?.click();
        else if (cancel) cancel.click();
        else if (search) {
          history.replaceState({ ...history.state, focusKey: undefined }, '');
          router.saveState({ search: '' });
          close.current();
        } else router.back();
        return;
      }
      if (key === 'Enter') {
        if (e.repeat) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        if (input) return;
        if (el.matches(selector)) {
          e.preventDefault();
          el.click();
        } else refresh();
        return;
      }
      if (!key.startsWith('Arrow')) return;
      const horizontal = key === 'ArrowLeft' || key === 'ArrowRight';
      if (
        input &&
        (el.matches('textarea,select') ||
          el.isContentEditable ||
          (horizontal &&
            ((el as HTMLInputElement).selectionStart !== (el as HTMLInputElement).selectionEnd ||
              (key === 'ArrowLeft'
                ? (el as HTMLInputElement).selectionStart !== 0
                : (el as HTMLInputElement).selectionEnd !== (el as HTMLInputElement).value.length))))
      )
        return;
      if (horizontal && el.matches('[role=tab],input[type=radio]')) return;
      e.preventDefault();
      e.stopPropagation();
      pending = undefined;
      fresh = false;
      const list = targets(modal || document);
      if (!list.includes(el)) {
        focus(list[0]);
        return;
      }
      const rect = el.getBoundingClientRect();
      let best: HTMLElement | undefined;
      let min = Infinity;
      const row = el.closest('.overflow-auto');
      for (const candidate of list) {
        if (candidate === el) continue;
        if (horizontal && !!el.closest('#navbar') !== !!candidate.closest('#navbar')) continue;
        if (key === 'ArrowUp' && el.closest('#navbar')) continue;
        if (key === 'ArrowDown' && candidate.closest('#navbar')) continue;
        if (row && horizontal && !row.contains(candidate)) continue;
        const box = candidate.getBoundingClientRect();
        const strip = candidate.closest('.overflow-auto');
        if (strip && strip !== row && (box.right <= 0 || box.left >= innerWidth)) continue;
        if (
          !horizontal &&
          el.closest('#navbar') &&
          key === 'ArrowDown' &&
          !candidate.closest('#navbar') &&
          box.bottom < rect.bottom
        )
          continue;
        const value = score(rect, box, key) + (candidate.closest('#navbar') && !horizontal ? 20000 : 0);
        if (value < min) {
          min = value;
          best = candidate;
        }
      }
      if (best && page.contains(best)) previousIndex = targets(page).indexOf(best);
      focus(best);
    }
    const observer = new MutationObserver(schedule);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['class', 'disabled', 'hidden', 'style', 'aria-disabled', 'inert', 'tabindex'],
    });
    window.addEventListener('resize', schedule);
    document.addEventListener('keydown', keydown, true);
    document.addEventListener('focusin', remember);
    document.addEventListener('click', save, true);
    refresh();
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      document.body.classList.remove('keyboard-nav');
      window.removeEventListener('resize', schedule);
      document.removeEventListener('keydown', keydown, true);
      document.removeEventListener('focusin', remember);
      document.removeEventListener('click', save, true);
    };
  }, [route, search]);
  return null;
}
