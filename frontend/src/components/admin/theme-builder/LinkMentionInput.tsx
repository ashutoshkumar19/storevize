import { AtSign, ExternalLink, Link2 } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { buildLinkDestinations, type LinkDestinationOption } from '../../../../../shared/link-resolver';
import type { Category, CmsPage, LinkTargetRef, PageSection, Product } from '../../../../../shared/types';

interface LinkMentionInputProps {
  value: string;
  linkRef?: LinkTargetRef;
  onChange: (target: string, linkRef?: LinkTargetRef) => void;
  cmsPages: CmsPage[];
  categories: Category[];
  products: Product[];
  sections?: PageSection[];
  placeholder?: string;
  className?: string;
}

export function LinkMentionInput({
  value,
  linkRef,
  onChange,
  cmsPages,
  categories,
  products,
  sections,
  placeholder = 'Type @ to link a page, product, category, or paste URL',
  className = '',
}: LinkMentionInputProps) {
  const [open, setOpen] = useState(false);
  const [highlightIdx, setHighlightIdx] = useState(0);
  const [filterText, setFilterText] = useState('');
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  const destinations = useMemo(
    () =>
      buildLinkDestinations({
        cmsPages,
        categories,
        products,
        sections,
        query: filterText,
      }),
    [cmsPages, categories, products, sections, filterText],
  );

  const grouped = useMemo(() => {
    const map = new Map<LinkDestinationOption['group'], LinkDestinationOption[]>();
    for (const opt of destinations) {
      const arr = map.get(opt.group) ?? [];
      arr.push(opt);
      map.set(opt.group, arr);
    }
    return Array.from(map.entries());
  }, [destinations]);

  const selectOption = (opt: LinkDestinationOption) => {
    onChange(opt.target, opt.linkRef);
    setOpen(false);
    setFilterText('');
  };

  const handleInputChange = (nextVal: string) => {
    onChange(nextVal, undefined);
    const atIdx = nextVal.lastIndexOf('@');
    if (atIdx >= 0) {
      setFilterText(nextVal.slice(atIdx));
      setOpen(true);
      setHighlightIdx(0);
    } else if (open) {
      setFilterText(nextVal);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open) {
      if (e.key === '@') {
        setOpen(true);
        setHighlightIdx(0);
      }
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIdx((i) => Math.min(destinations.length - 1, i + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIdx((i) => Math.max(0, i - 1));
    } else if (e.key === 'Enter' && destinations[highlightIdx]) {
      e.preventDefault();
      selectOption(destinations[highlightIdx]);
    } else if (e.key === 'Escape') {
      setOpen(false);
    }
  };

  return (
    <div ref={wrapperRef} className="relative">
      <div className="flex items-center gap-1">
        <div className="relative flex-1">
          <input
            value={value}
            onChange={(e) => handleInputChange(e.target.value)}
            onFocus={() => {
              if (value.includes('@')) setOpen(true);
            }}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            className={`w-full pr-7 px-2 py-1 rounded border border-[#CBD5E1] dark:border-slate-700 bg-white dark:bg-slate-950 font-mono-tabular text-xs ${className}`}
          />
          <button
            type="button"
            title="Browse linkable destinations (@)"
            onClick={() => {
              setFilterText('');
              setOpen((o) => !o);
              setHighlightIdx(0);
            }}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-[#1875F0]"
          >
            <AtSign className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {linkRef && (
        <div className="mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#1875F0]/10 text-[#1875F0] text-[10px] font-medium">
          {linkRef.type === 'external' ? <ExternalLink className="w-2.5 h-2.5" /> : <Link2 className="w-2.5 h-2.5" />}
          <span>
            Linked: {linkRef.label || linkRef.slug || linkRef.refId || linkRef.url} ({linkRef.type.replace('_', ' ')})
          </span>
        </div>
      )}

      {open && (
        <div className="absolute left-0 right-0 z-50 mt-1 max-h-64 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl p-1.5 text-xs">
          <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400 flex items-center justify-between">
            <span>Select Destination</span>
            <span>↑↓ Enter</span>
          </div>
          {destinations.length === 0 ? (
            <div className="px-2 py-3 text-center text-slate-400">No matching destinations. Paste any https:// URL.</div>
          ) : (
            grouped.map(([groupName, items]) => (
              <div key={groupName} className="mt-1">
                <div className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">{groupName}</div>
                {items.map((opt) => {
                  const flatIdx = destinations.indexOf(opt);
                  const active = flatIdx === highlightIdx;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onMouseEnter={() => setHighlightIdx(flatIdx)}
                      onClick={() => selectOption(opt)}
                      className={`w-full text-left px-2 py-1.5 rounded flex items-center justify-between gap-2 ${
                        active ? 'bg-[#1875F0] text-white' : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`}
                    >
                      <span className="font-medium truncate">{opt.label}</span>
                      <span className={`text-[10px] font-mono-tabular truncate ${active ? 'text-blue-100' : 'text-slate-400'}`}>
                        {opt.subtitle}
                      </span>
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}
