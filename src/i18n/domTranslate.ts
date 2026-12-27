import { useEffect } from 'react';
import { translateKoToEn } from './enDict';
import { isEn, type Lang } from './lang';

const origText = new WeakMap<Text, string>();
const origAttrs = new WeakMap<Element, Record<string, string>>();
const ATTRS = ['title', 'placeholder', 'aria-label'] as const;

export function tr(text: string): string {
  return isEn() ? translateKoToEn(text) : text;
}

function shouldSkip(node: Node | null): boolean {
  let cur: Node | null = node;
  while (cur) {
    if (cur instanceof Element) {
      if (cur.hasAttribute('data-no-i18n')) return true;
      const tag = cur.tagName;
      if (tag === 'SCRIPT' || tag === 'STYLE') return true;
    }
    cur = cur.parentNode;
  }
  return false;
}

function processTextNode(node: Text, toEn: boolean) {
  if (shouldSkip(node)) return;
  const val = node.nodeValue ?? '';
  if (toEn) {
    if (!/[가-힣]/.test(val)) return;
    origText.set(node, val);
    const translated = translateKoToEn(val);
    if (translated !== val) node.nodeValue = translated;
  } else {
    const saved = origText.get(node);
    if (saved !== undefined && node.nodeValue !== saved) {
      node.nodeValue = saved;
    }
  }
}

function processElementAttrs(el: Element, toEn: boolean) {
  if (el.hasAttribute('data-no-i18n')) return;
  for (const attr of ATTRS) {
    const val = el.getAttribute(attr);
    if (!val) continue;
    if (toEn) {
      if (!/[가-힣]/.test(val)) continue;
      const rec = origAttrs.get(el) ?? {};
      rec[attr] = val;
      origAttrs.set(el, rec);
      const translated = translateKoToEn(val);
      if (translated !== val) el.setAttribute(attr, translated);
    } else {
      const saved = origAttrs.get(el)?.[attr];
      if (saved !== undefined && val !== saved) el.setAttribute(attr, saved);
    }
  }
}

function walkAndApply(root: Node, toEn: boolean) {
  if (root.nodeType === Node.TEXT_NODE) {
    processTextNode(root as Text, toEn);
    return;
  }
  if (root instanceof Element) {
    processElementAttrs(root, toEn);
  }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let cur: Node | null = walker.nextNode();
  while (cur) {
    if (cur.nodeType === Node.TEXT_NODE) processTextNode(cur as Text, toEn);
    else if (cur instanceof Element) processElementAttrs(cur, toEn);
    cur = walker.nextNode();
  }
}

/**
 * Automatically translates all rendered Korean text & tooltips inside `#root` to natural English
 * when `lang === 'en'`, and restores original Korean losslessly when `lang === 'ko'`.
 */
export function useDomTranslate(lang: Lang) {
  useEffect(() => {
    const root = document.getElementById('root');
    if (!root) return;
    const toEn = lang === 'en';
    document.documentElement.lang = lang;

    let applying = false;
    const run = (nodes?: Node[]) => {
      if (applying) return;
      applying = true;
      try {
        if (nodes && nodes.length > 0) {
          for (const n of nodes) walkAndApply(n, toEn);
        } else {
          walkAndApply(root, toEn);
        }
      } finally {
        applying = false;
      }
    };

    run();

    if (!toEn) return;

    const observer = new MutationObserver((mutations) => {
      if (applying) return;
      const dirty: Node[] = [];
      for (const m of mutations) {
        if (m.type === 'characterData') {
          dirty.push(m.target);
        } else if (m.type === 'childList') {
          m.addedNodes.forEach((n) => dirty.push(n));
        } else if (m.type === 'attributes' && m.target instanceof Element) {
          dirty.push(m.target);
        }
      }
      if (dirty.length > 0) run(dirty);
    });

    observer.observe(root, {
      subtree: true,
      childList: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['title', 'placeholder', 'aria-label'],
    });

    return () => observer.disconnect();
  }, [lang]);
}
