import { GLOSSARY } from '../../lib/business'

export default function Glossary() {
  return (
    <details className="business-details">
      <summary>What do these words mean?</summary>
      <dl style={{ display: 'grid', gridTemplateColumns: 'max-content 1fr', gap: '6px 14px', fontSize: 13, marginTop: 8 }}>
        {GLOSSARY.map(([word, meaning]) => <div key={word} style={{ display: 'contents' }}><dt style={{ fontWeight: 600, color: 'var(--text)' }}>{word}</dt><dd style={{ margin: 0, color: 'var(--text-2)' }}>{meaning}</dd></div>)}
      </dl>
    </details>
  )
}
