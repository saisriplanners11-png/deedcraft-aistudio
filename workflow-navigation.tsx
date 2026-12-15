import React, { useId, useLayoutEffect, useRef, useState } from 'react';
import { AlertCircle, Check, LayoutGrid, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import './workflow-navigation.css';

type WorkflowNavigationProps = {
  steps: { id: number; label: string; phase: number }[];
  current: number;
  statuses: Record<number, string>;
  title: string;
  onNavigate: (step: number) => void;
};

export function WorkflowNavigation({ steps, current, statuses, title, onNavigate }: WorkflowNavigationProps) {
  const [expanded, setExpanded] = useState(() => !window.matchMedia('(max-width: 767px)').matches);
  const [hovered, setHovered] = useState(false);
  const [keyboardPreview, setKeyboardPreview] = useState(false);
  const contentId = useId();
  const toggle = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLOListElement>(null);
  const index = steps.findIndex(step => step.id === current);
  const preview = !expanded && (hovered || keyboardPreview);
  const visibleExpanded = expanded || preview;
  const completeCount = steps.filter(step => statuses[step.id] === 'Complete').length;

  useLayoutEffect(() => {
    const container = list.current;
    const active = container?.querySelector<HTMLElement>('[aria-current="step"]');
    if (!container || !active) return;
    const bounds = container.getBoundingClientRect();
    const item = active.getBoundingClientRect();
    if (item.top < bounds.top) container.scrollTop -= bounds.top - item.top;
    else if (item.bottom > bounds.bottom) container.scrollTop += item.bottom - bounds.bottom;
    if (item.left < bounds.left) container.scrollLeft -= bounds.left - item.left;
    else if (item.right > bounds.right) container.scrollLeft += item.right - bounds.right;
  }, [current, visibleExpanded]);

  const ToggleIcon = expanded ? PanelLeftClose : PanelLeftOpen;
  const toggleLabel = expanded ? 'Collapse deed steps' : preview ? 'Keep deed steps open' : 'Expand deed steps';

  return <nav className="workflow-navigation" aria-label="Deed steps" data-expanded={visibleExpanded} data-preview={preview}
    onPointerLeave={() => setHovered(false)}
    onFocus={event => {
      if (!expanded && event.target !== toggle.current && event.target.matches(':focus-visible') && window.matchMedia('(min-width: 768px)').matches) setKeyboardPreview(true);
    }}
    onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setKeyboardPreview(false);
    }}
    onKeyDown={event => {
      if (event.key !== 'Escape' || !preview) return;
      event.preventDefault();
      event.stopPropagation();
      toggle.current?.focus();
      setHovered(false);
      setKeyboardPreview(false);
    }}>
    <div className="workflow-rail-header">
      <div className="studio-rail-brand"><span aria-hidden="true">D</span><strong>DeedCraft</strong></div>
      <span className="workflow-current-step">{index < 0 ? 'Draft overview' : `Step ${index + 1} of ${steps.length} · ${steps[index].label}`}</span>
      <button ref={toggle} type="button" className="workflow-rail-toggle" aria-label={toggleLabel} title={toggleLabel} aria-expanded={visibleExpanded} aria-controls={contentId} onClick={() => {
        setHovered(false);
        setKeyboardPreview(false);
        setExpanded(value => !value);
      }}>
        <ToggleIcon size={19} aria-hidden="true" />
      </button>
    </div>
    <div id={contentId} className="workflow-rail-content" onPointerEnter={event => {
      if (!expanded && event.pointerType === 'mouse' && window.matchMedia('(min-width: 768px)').matches) setHovered(true);
    }}>
      <div className="workflow-nav-context">
        <strong>{title}</strong>
        <span>{completeCount} of {steps.length} sections complete</span>
        <progress className="studio-rail-progress" aria-label="Sections complete" max={steps.length} value={completeCount} />
        <button type="button" aria-label="Draft overview" title="Draft overview" aria-current={current === -1 ? 'page' : undefined} onClick={() => onNavigate(-1)}><LayoutGrid size={16} aria-hidden="true" /><span>Draft overview</span></button>
      </div>
      <ol ref={list} className="workflow-steps">{steps.map((step, position) => {
        const status = statuses[step.id];
        const needsReview = status === 'Needs review';
        const done = status === 'Complete';
        const optional = step.id >= 10;
        const label = `${position + 1} ${step.label} — ${status}${optional ? ' — Optional' : ''}`;
        const phaseLabel = ['', 'Setup & sources', 'Property', steps.some(item => item.id === 5) ? 'Parties & payments' : 'Parties', 'Review & finish'][step.phase];
        return <React.Fragment key={step.id}>
          {current !== 10 && step.phase !== steps[position - 1]?.phase && <li className="paper-rail-group" aria-hidden="true">{phaseLabel}</li>}
          <li>
          <button type="button" className={`${current === step.id ? 'active ' : ''}${done ? 'complete' : ''}`} aria-label={label} title={label} aria-current={current === step.id ? 'step' : undefined} onClick={() => onNavigate(step.id)}>
            <span className="workflow-step-number" aria-hidden="true">{done && current !== step.id ? <Check size={14} /> : position + 1}</span>
            <strong aria-hidden="true">{step.label}</strong>
            <span className="workflow-step-state" aria-hidden="true">{needsReview ? <AlertCircle size={15} /> : optional ? <small>Optional</small> : null}</span>
          </button>
          </li>
        </React.Fragment>;
      })}</ol>
      <div className="workflow-mobile-navigation">
        <label htmlFor="mobile-step"><span>Jump to section</span><select id="mobile-step" aria-label="Jump to section" value={current} onChange={event => onNavigate(Number(event.target.value))}>
          <option value={-1}>Draft overview</option>{steps.map((step, i) => <option key={step.id} value={step.id}>{i + 1}. {step.label}</option>)}
        </select></label>
      </div>
    </div>
  </nav>;
}
