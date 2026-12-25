import { useEffect, useId, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { autocomplete } from '@/lib/search'
import Icon from '@/components/Icon/Icon'
import styles from './SearchBox.module.css'

function useDebounce<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return debounced
}

/** Product search with name suggestions: header, menu drawer and search page share it. */
export default function SearchBox({ onSearch }: { onSearch?: () => void }) {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [params] = useSearchParams()
  const keyword = pathname === '/search' ? params.get('keyword') ?? '' : ''

  const [value, setValue] = useState(keyword)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const inputRef = useRef<HTMLInputElement>(null)
  const id = useId()

  // Follow the address bar: back, forward and searches made elsewhere.
  useEffect(() => setValue(keyword), [keyword])

  const prefix = useDebounce(value.trim(), 250)
  const { data } = useQuery({
    queryKey: ['search', 'autocomplete', prefix],
    queryFn: ({ signal }) => autocomplete(prefix, 8, signal),
    enabled: open && prefix.length > 0,
    staleTime: 30_000,
  })
  const suggestions = open && value.trim() ? data?.suggestions ?? [] : []

  const close = () => {
    setOpen(false)
    setActive(-1)
  }
  const search = (text: string) => {
    const next = text.trim()
    setValue(next)
    close()
    inputRef.current?.blur()
    navigate(next ? `/search?${new URLSearchParams({ keyword: next })}` : '/search')
    onSearch?.()
  }

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    // Hangul IME: the Enter that confirms a syllable must not pick a suggestion.
    if (event.nativeEvent.isComposing || event.keyCode === 229 || suggestions.length === 0) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      setActive((index) => Math.max(-1, Math.min(suggestions.length - 1, index + step)))
    } else if (event.key === 'Enter' && active >= 0) {
      event.preventDefault()
      search(suggestions[active])
    } else if (event.key === 'Escape') {
      // Only the suggestions close, not the menu drawer around the box.
      event.preventDefault()
      event.stopPropagation()
      close()
    }
  }

  return (
    <form
      className={styles.form}
      role="search"
      onSubmit={(event) => { event.preventDefault(); search(value) }}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) close() }}
    >
      <div className={styles.bar}>
        <input
          ref={inputRef}
          type="search"
          role="combobox"
          className={styles.input}
          value={value}
          placeholder="상품이나 브랜드 이름"
          aria-label="상품 검색"
          aria-expanded={suggestions.length > 0}
          aria-autocomplete="list"
          aria-controls={suggestions.length > 0 ? `${id}-list` : undefined}
          aria-activedescendant={active >= 0 && active < suggestions.length ? `${id}-${active}` : undefined}
          autoComplete="off"
          spellCheck={false}
          maxLength={100}
          onChange={(event) => { setValue(event.target.value); setOpen(true); setActive(-1) }}
          onKeyDown={handleKeyDown}
        />
        {value && (
          <button type="button" className={styles.iconBtn} aria-label="검색어 지우기" onClick={() => { setValue(''); close(); inputRef.current?.focus() }}>
            <Icon name="close" size={16} />
          </button>
        )}
        <button type="submit" className={styles.iconBtn} aria-label="검색">
          <Icon name="search" size={18} />
        </button>
      </div>
      {suggestions.length > 0 && (
        <ul id={`${id}-list`} className={styles.suggestions} role="listbox" aria-label="추천 상품 이름">
          {suggestions.map((suggestion, index) => (
            <li
              key={suggestion}
              id={`${id}-${index}`}
              role="option"
              aria-selected={index === active}
              className={styles.suggestion}
              // Keep the focus in the field, so its blur does not close the list first.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => search(suggestion)}
            >
              <Icon name="search" size={14} />
              {suggestion}
            </li>
          ))}
        </ul>
      )}
    </form>
  )
}
