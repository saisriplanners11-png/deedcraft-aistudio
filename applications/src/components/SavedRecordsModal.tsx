import React, { useLayoutEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FolderOpen,
  Search,
  Trash2,
  ArrowLeft,
} from 'lucide-react';
import { CcCopyFormData, FormType, getRecordFormLabel, RecordStatus, SavedRecord } from '../types/forms';

interface SavedRecordsModalProps {
  isOpen: boolean;
  onClose: () => void;
  records: SavedRecord[];
  onLoad: (record: SavedRecord) => void;
  onDelete: (id: string) => void;
  onClearAll: () => Promise<void> | void;
  onOpenReports: () => void;
}

const FILTER_LABELS: Record<string, string> = {
  all: 'All Forms',
  ccCopy: 'Certified Copy',
  personalSearch: 'Personal Search',
  mvOpen: 'MV Open Plot',
  mvHouse: 'MV House',
  ec: 'EC Application',
  indent: 'Stamp Indent',
};

const STATUS_BADGE: Record<
  RecordStatus,
  { label: string; color: string; Icon: React.FC<{ className?: string }> }
> = {
  pending: { label: 'Pending', color: 'text-amber-700', Icon: Clock },
  complete: { label: 'Complete', color: 'text-emerald-700', Icon: CheckCircle2 },
  due: { label: 'Due', color: 'text-red-700', Icon: AlertCircle },
};

export const SavedRecordsModal: React.FC<SavedRecordsModalProps> = ({
  isOpen,
  onClose,
  records,
  onLoad,
  onDelete,
  onClearAll,
  onOpenReports,
}) => {
  const [query, setQuery] = useState('');
  const [filterType, setFilterType] = useState<
    'all' | FormType | 'personalSearch'
  >('all');
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const dialogRef = useRef<HTMLDialogElement>(null);
  const backRef = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    if (!isOpen) return;
    const dialog = dialogRef.current!;
    const opener = document.activeElement;
    dialog.showModal();
    backRef.current?.focus();
    return () => {
      dialog.close();
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const filtered = records.filter((rec) => {
    let matchesType = true;
    if (filterType !== 'all') {
      if (filterType === 'ccCopy') {
        if (rec.formType !== 'ccCopy') matchesType = false;
        else {
          const d = rec.data as CcCopyFormData;
          if (d?.applicationType === 'PERSONAL SEARCH') matchesType = false;
        }
      } else if (filterType === 'personalSearch') {
        if (rec.formType !== 'ccCopy') matchesType = false;
        else {
          const d = rec.data as CcCopyFormData;
          if (d?.applicationType !== 'PERSONAL SEARCH') matchesType = false;
        }
      } else {
        matchesType = rec.formType === filterType;
      }
    }
    const formLabel = getRecordFormLabel(rec);
    const matchesQuery =
      !query.trim() ||
      rec.title.toLowerCase().includes(query.toLowerCase()) ||
      rec.applicantName.toLowerCase().includes(query.toLowerCase()) ||
      rec.mobileNo.toLowerCase().includes(query.toLowerCase()) ||
      formLabel.toLowerCase().includes(query.toLowerCase());
    return matchesType && matchesQuery;
  });

  return (
    <dialog
      ref={dialogRef}
      className="m-auto max-h-[calc(100dvh_-_2rem)] w-[calc(100%_-_2rem)] max-w-2xl overflow-hidden rounded-xl border border-slate-200 bg-white p-0 shadow-xl backdrop:bg-slate-900/40 no-print"
      aria-label="Saved Applications"
      onCancel={event => { event.preventDefault(); onClose(); }}
      onKeyDown={event => {
        if (event.key !== 'Tab') return;
        const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), [tabindex="0"]'));
        const boundary = event.shiftKey ? controls[0] : controls.at(-1);
        if (document.activeElement !== boundary) return;
        event.preventDefault();
        (event.shiftKey ? controls.at(-1) : controls[0])?.focus();
      }}
    >
      <div className="flex max-h-[calc(100dvh_-_2rem_-_2px)] flex-col">
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 px-4 py-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Saved Backend Entries
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Reload saved applications or jump to the Status Report
            </p>
          </div>
          <button
            ref={backRef}
            type="button"
            onClick={onClose}
            aria-label="Back from saved entries"
            className="applications-back"
          >
            <ArrowLeft size={16} aria-hidden="true" /> Back
          </button>
        </div>
        <div className="min-h-0 overflow-y-auto overscroll-contain" tabIndex={0} aria-label="Saved entries and filters">
          <div className="flex flex-wrap items-center gap-2 px-4 pt-3">
            {records.length > 0 &&
              (confirmClearAll ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={async () => {
                      await onClearAll();
                      setConfirmClearAll(false);
                    }}
                    className="rounded-md bg-red-600 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-red-700 transition-colors"
                  >
                    Confirm Clear All
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(false)}
                    className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmClearAll(true)}
                  className="rounded-md border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 transition-colors"
                >
                  Clear All
                </button>
              ))}
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenReports();
              }}
              className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
            >
              Open Full Report
            </button>
          </div>

          <div className="p-4 border-b border-slate-200 bg-slate-50/70 space-y-3">
            <div className="relative">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search saved entries by applicant, mobile, or title..."
                className="w-full rounded-md border border-slate-300 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  'all',
                  'ccCopy',
                  'personalSearch',
                  'mvOpen',
                  'mvHouse',
                  'ec',
                  'indent',
                ] as const
              ).map((type) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => setFilterType(type)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    filterType === type
                      ? 'bg-slate-900 text-white'
                      : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {FILTER_LABELS[type]}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-200">
            {filtered.length === 0 ? (
              <div className="py-12 px-6 text-center">
                <FolderOpen className="h-8 w-8 text-slate-300 mx-auto mb-2.5" />
                <p className="text-sm font-medium text-slate-700">
                  No saved applications found
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  Fill out any form and click &ldquo;Save&rdquo; at the bottom to store it in the backend.
                </p>
              </div>
            ) : (
              filtered.map((rec) => {
                const badge = STATUS_BADGE[rec.status || 'pending'];
                const StatusIcon = badge.Icon;
                return (
                  <div
                    key={rec.id}
                    className="flex items-center justify-between gap-4 px-5 py-3.5 hover:bg-slate-50 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 truncate">
                        {rec.title}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 mt-0.5">
                        <span className={`inline-flex items-center gap-1 font-medium ${badge.color}`}>
                          <StatusIcon className="h-3 w-3" />
                          {badge.label}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{getRecordFormLabel(rec)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {new Date(rec.updatedAt).toLocaleString()}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          onLoad(rec);
                          onClose();
                        }}
                        className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
                      >
                        Load Form
                      </button>
                      <button
                        type="button"
                        onClick={() => onDelete(rec.id)}
                        aria-label={`Delete ${rec.title}`}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </dialog>
  );
};
