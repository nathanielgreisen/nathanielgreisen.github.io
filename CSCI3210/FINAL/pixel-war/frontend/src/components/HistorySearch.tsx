import { useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { api } from '../api';

const byUsername = new Intl.Collator(undefined, { sensitivity: 'base' });

interface SearchResult { prefix: string; names: string[]; failed: boolean }

export default function HistorySearch({ value, ownUsername, onChange, onSelect }: {
  value: string;
  ownUsername?: string;
  onChange: (value: string) => void;
  onSelect: (username: string) => void;
}) {
  const id = useId();
  const listId = `${id}-matches`;
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [result, setResult] = useState<SearchResult>();
  const prefix = value.trim().toLowerCase();
  const matches = result?.prefix === prefix ? result : undefined;
  const names = matches?.names ?? [];
  const expanded = open && names.length > 0;
  const activeId = expanded && names[activeIndex] ? `${listId}-${activeIndex}` : undefined;

  useEffect(() => {
    if (!open || !prefix) return;
    const controller = new AbortController();
    const { signal } = controller;
    const timer = window.setTimeout(async () => {
      try {
        const names = await api.searchHistoryUsernames(prefix, signal);
        if (signal.aborted) return;
        if (ownUsername?.toLowerCase().startsWith(prefix) && !names.includes(ownUsername)) names.push(ownUsername);
        setResult({ prefix, names: names.sort(byUsername.compare), failed: false });
      } catch {
        if (!signal.aborted) setResult({ prefix, names: [], failed: true });
      }
    }, 140);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [open, ownUsername, prefix]);

  useEffect(() => {
    if (activeId) document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' });
  }, [activeId]);

  function hide() {
    setOpen(false);
    setActiveIndex(-1);
  }

  function select(username: string) {
    hide();
    onSelect(username);
  }

  function useKeyboard(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      hide();
      return;
    }
    if (!expanded) {
      if (event.key === 'ArrowDown') setOpen(true);
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const direction = event.key === 'ArrowDown' ? 1 : -1;
      setActiveIndex(index => index < 0 && direction < 0 ? names.length - 1 :
        (index + direction + names.length) % names.length);
    } else if (event.key === 'Enter') {
      const username = names[activeIndex] ?? names.find(name => name.toLowerCase() === prefix) ??
        (names.length === 1 ? names[0] : undefined);
      if (username) {
        event.preventDefault();
        select(username);
      }
    }
  }

  return <div className="history-search">
    <label htmlFor={id}>Search by username</label>
    <div className="history-search-controls">
      <div className="history-search-field">
        <input id={id} ref={input} type="text" role="combobox" value={value} autoComplete="off" spellCheck={false}
          aria-autocomplete="list" aria-expanded={expanded} aria-controls={expanded ? listId : undefined}
          aria-activedescendant={activeId} maxLength={150} onFocus={() => setOpen(true)} onBlur={hide}
          onKeyDown={useKeyboard} onChange={event => {
            setActiveIndex(-1);
            setOpen(true);
            onChange(event.currentTarget.value);
          }} />
        {expanded && <ul id={listId} className="history-search-results" role="listbox" aria-label="Matching usernames">
          {names.map((name, index) => <li key={name} id={`${listId}-${index}`} role="option"
            aria-selected={index === activeIndex} onMouseDown={event => event.preventDefault()}
            onClick={() => select(name)}>{name}</li>)}
        </ul>}
      </div>
      {value && <button type="button" onClick={() => { hide(); onChange(''); input.current?.focus(); }}>Clear search</button>}
    </div>
    {open && prefix && names.length === 0 && <p className="history-search-status" role="status">
      {!matches ? 'Searching usernames…' : matches.failed ? 'Could not load matching usernames.' : 'No matching usernames.'}
    </p>}
  </div>;
}
