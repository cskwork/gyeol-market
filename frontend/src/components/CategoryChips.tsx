import { Link } from 'react-router-dom'
import { pouchStyle, useCategoryTree } from '@/lib/categories'

/** Switches between categories; `hrefOf(null)` is the "all products" choice. */
export default function CategoryChips({ current, hrefOf }: { current: number | null; hrefOf: (id: number | null) => string }) {
  const { data } = useCategoryTree()
  const choices = [{ id: null, name: '전체', slug: undefined }, ...(data?.categories ?? [])]
  return (
    <nav aria-label="카테고리 바꾸기">
      <ul className="chips">
        {choices.map(({ id, name, slug }) => (
          <li key={id ?? 'all'}>
            <Link to={hrefOf(id)} className="chip" style={pouchStyle(slug)} aria-current={id === current ? 'page' : undefined}>
              <span className="chip__swatch" aria-hidden="true" />
              {name}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  )
}
