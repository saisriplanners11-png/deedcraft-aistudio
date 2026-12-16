import React, { createContext, createElement, forwardRef, useContext } from 'react';
import { useUiLanguage } from './store';
import { uiText } from './text';
import { SuggestionInput } from './suggestion-input';
import './select-options.css';

const TranslateContent = createContext(true);
const wrappers = new Map<string, React.ElementType>();
const textAttributes = ['aria-label', 'aria-description', 'aria-valuetext', 'title', 'placeholder', 'alt'];
const sourceClasses = /(?:^|\s)(?:schedule-text-preview|a4-paper|a4-paper-compact|print-only-container|plan-sketch-registration-preview)(?:\s|$)/;

/** A React presentation boundary: no DOM mutations, form-value translation or network calls. */
export function localizedTag(tag: string): React.ElementType {
  if (wrappers.has(tag)) return wrappers.get(tag)!;
  const Localized = forwardRef<HTMLElement, Record<string, any>>(function UiElement(props, ref) {
    const enabled = useContext(TranslateContent);
    const language = useUiLanguage();
    const skip = !enabled || props.translate === 'no' || props['data-ui-literal'] || tag === 'svg' || tag === 'script' || tag === 'style' || props.contentEditable || sourceClasses.test(props.className || '');
    const next: Record<string, any> = { ...props, ref };
    if (!skip) {
      for (const attr of textAttributes) if (typeof next[attr] === 'string') next[attr] = uiText(next[attr], language);
      const translateChild = (child: React.ReactNode): React.ReactNode => typeof child === 'string' ? uiText(child, language) : Array.isArray(child) ? child.map(translateChild) : child;
      next.children = tag === 'textarea' ? props.children : translateChild(props.children);
      // A caption-only option has an implicit value. Make that original value
      // explicit before translating its caption, including older bilingual values.
      if (tag === 'option' && next.value === undefined && typeof props.children === 'string') next.value = props.children;
    }
    const element = tag === 'input' && typeof next.list === 'string' && next.list
      ? createElement(SuggestionInput, { ...next, ref })
      : createElement(tag, next);
    return skip && enabled ? createElement(TranslateContent.Provider, { value: false }, element) : element;
  });
  Localized.displayName = `Ui(${tag})`;
  wrappers.set(tag, Localized);
  return Localized;
}
