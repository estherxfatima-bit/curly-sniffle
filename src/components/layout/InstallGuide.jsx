import { createPortal } from 'react-dom'
import { Ellipsis, Menu, Share, SquarePlus, X } from 'lucide-react'
import useLockBodyScroll from '../../hooks/useLockBodyScroll'

// Walks someone through adding Life OS to an iPhone. The buttons moved in newer
// versions of Safari, so both places are shown. It sits at the top so Safari's
// own buttons, at the bottom, stay in reach.
export default function InstallGuide({ onClose }) {
  useLockBodyScroll()
  const other = /CriOS|FxiOS|EdgiOS/.test(navigator.userAgent)
  return createPortal(
    <div className="install-back" onClick={onClose}>
      <section className="install-guide" role="dialog" aria-modal="true" aria-label="Add Life OS to your Home Screen" onClick={e => e.stopPropagation()}>
        <header><h2>Add Life OS to your Home Screen</h2><button className="btn-icon" aria-label="Close" onClick={onClose}><X size={18} /></button></header>
        <ol>
          {other && <li><p>Open this page in <b>Safari</b> first</p></li>}
          <li><span><Menu size={18} /><Ellipsis size={18} /><Share size={18} /></span><p>By the web address, press <b>Share</b>. If you can't see it, press the lines or dots first.</p></li>
          <li><span><SquarePlus size={18} /></span><p>Press <b>Add to Home Screen</b>. You may need to scroll down or press More.</p></li>
          <li><p>Keep <b>Open as Web App</b> on if you see it, then press <b>Add</b></p></li>
          <li><span><img src="/icon-192.png" alt="" /></span><p>Close Safari and open <b>Life OS from the new icon</b>. Sign in, and it asks about alerts.</p></li>
        </ol>
        <p>It worked if there is no web address on the screen.</p>
      </section>
    </div>, document.body)
}
