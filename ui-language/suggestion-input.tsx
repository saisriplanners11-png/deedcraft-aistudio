import { useEffect, useId, useRef, useState, type CSSProperties, type InputHTMLAttributes, type Ref } from 'react';
import { createPortal } from 'react-dom';
import { jsx } from 'react/jsx-runtime';

type Props = InputHTMLAttributes<HTMLInputElement> & { ref?: Ref<HTMLElement> };
type Suggestion = { value: string; label: string };

export function SuggestionInput({ ref: inputRef, list, onChange, onClick, onBlur, onKeyDown, ...props }: Props) {
  const listboxId = useId();
  const input = useRef<HTMLInputElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [options, setOptions] = useState<Suggestion[]>([]);
  const [active, setActive] = useState(-1);
  const [position, setPosition] = useState<CSSProperties>();
  const open = options.length > 0;

  function close() {
    setOptions([]);
    setActive(-1);
  }

  function show(query = '') {
    const element = input.current;
    if (!element || element.disabled || element.readOnly || !list) return;
    const datalist = element.ownerDocument.getElementById(list) as HTMLDataListElement | null;
    const search = query.toLowerCase().trim();
    const matches = Array.from(datalist?.options ?? [])
      .filter(option => !option.disabled && option.value && [option.value, option.label].some(text => text.toLowerCase().includes(search)))
      .map(option => ({ value: option.value, label: option.label || option.value }));
    const rect = element.getBoundingClientRect();
    const viewport = element.ownerDocument.documentElement;
    const width = Math.min(Math.max(rect.width, 240), viewport.clientWidth - 16);
    const left = Math.max(8, Math.min(rect.left, viewport.clientWidth - width - 8));
    const below = viewport.clientHeight - rect.bottom;
    const above = rect.top;
    const aboveInput = below < 230 && above > below;
    setPosition({
      left, width,
      maxHeight: `min(var(--dc-option-window), ${Math.max(0, (aboveInput ? above : below) - 8)}px)`,
      ...(aboveInput ? { bottom: viewport.clientHeight - rect.top } : { top: rect.bottom }),
    });
    setOptions(matches);
    setActive(-1);
  }

  function choose(value: string) {
    const element = input.current;
    close();
    if (!element || element.value === value) return;
    // Use the native setter so React observes the edit through the original onChange.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(element, value);
    element.dispatchEvent(new Event('input', { bubbles: true }));
    close();
  }

  useEffect(() => {
    if (!open) return;
    const onScroll = (event: Event) => {
      if (event.target instanceof Node && menu.current?.contains(event.target)) return;
      close();
    };
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', close);
    };
  }, [open]);

  useEffect(() => {
    if (active >= 0) menu.current?.children[active]?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const target = input.current?.closest('dialog') ?? input.current?.ownerDocument.body;
  return <>
    {jsx('input', {
      ...props,
      ref: (element: HTMLInputElement | null) => {
        input.current = element;
        if (typeof inputRef === 'function') return inputRef(element);
        if (inputRef) inputRef.current = element;
      },
      role: 'combobox',
      'aria-autocomplete': 'list',
      'aria-expanded': open,
      'aria-controls': open ? listboxId : undefined,
      'aria-activedescendant': active >= 0 ? listboxId + '-' + active : undefined,
      onClick: (event) => { onClick?.(event); if (!event.defaultPrevented) show(); },
      onBlur: (event) => { close(); onBlur?.(event); },
      onChange: (event) => { onChange?.(event); show(event.currentTarget.value); },
      onKeyDown: (event) => {
        onKeyDown?.(event);
        if (event.defaultPrevented || event.nativeEvent.isComposing) return;
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault();
          if (!open) show();
          else setActive(index => event.key === 'ArrowDown' ? Math.min(index + 1, options.length - 1) : index < 0 ? options.length - 1 : Math.max(index - 1, 0));
        } else if (open && event.key === 'Escape') {
          event.preventDefault();
          event.stopPropagation();
          close();
        } else if (open && active >= 0 && event.key === 'Enter') {
          event.preventDefault();
          choose(options[active].value);
        }
      },
    })}
    {open && target && createPortal(
      <div ref={menu} id={listboxId} role="listbox" aria-label={props['aria-label'] || props.placeholder || 'Suggestions'}
        className="dc-suggestion-menu" style={position}>
        {options.map(({ value, label }, index) => (
          <div key={index} id={listboxId + '-' + index} role="option" aria-selected={active === index}
            className="dc-suggestion-option" title={label}
            onMouseDown={event => event.preventDefault()} onClick={event => { event.preventDefault(); event.stopPropagation(); choose(value); }}>
            {label}
          </div>
        ))}
      </div>, target)}
  </>;
}
