import { useState, useEffect } from 'react'
import { Link } from 'react-router-dom'
import '../../books.css'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../hooks/useAuth'
import { INK, pctOf } from '../../lib/books'
import Ring from '../ui/Ring'
import { Cover } from '../books/bits'

export default function CurrentlyReading() {
  const { user } = useAuth(), [books, setBooks] = useState(null)

  useEffect(() => {
    if (!user) return
    supabase.from('books').select('*').eq('user_id', user.id).eq('status', 'reading').order('started_at', { ascending: false })
      .then(({ data }) => setBooks(data || []))
  }, [user])

  return (
    <div className="card card-creative">
      <div className="flex items-center justify-between mb-4">
        <h3>Reading now</h3>
        <Link to="/books" style={{ fontSize: 14, color: 'var(--text)', textUnderlineOffset: 3 }}>Books</Link>
      </div>
      {books && !books.length && <p style={{ fontSize: 15, color: 'var(--text-2)' }}>Nothing on the go. <Link to="/books" style={{ color: 'var(--text)' }}>Pick a book</Link></p>}
      {books?.map(b => { const pct = pctOf(b); return <Link className="wk bk bk-dash" to="/books" key={b.id}><Cover book={b} /><span><b>{b.title}</b><small>{b.author}</small></span>{pct != null && <Ring pct={pct} cat={INK} size={58} />}</Link> })}
    </div>
  )
}
