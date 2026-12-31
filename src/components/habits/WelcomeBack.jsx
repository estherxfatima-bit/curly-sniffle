import { useState } from 'react'
import { smallOf } from '../../lib/habitUtils'
import { HabitPicture } from '../shared/Drawn'

// After a few days away, the whole page is one small thing to do.
export default function WelcomeBack({ list, hour, busy, onDone, onAll }) {
  const [at, setAt] = useState(0), habit = list[at % list.length], less = smallOf(habit), when = habit.time_of_day === 'pm' || hour >= 17 ? 'tonight' : 'today'
  return (
    <>
      <header className="wk-head hb-back">
        <div>
          <div className="hb-first"><span className="hb-coin"><HabitPicture emoji={habit.emoji} size={76} /></span><div><p>Welcome back, no catching up needed</p><h1>{less ? `${less} ${when}` : habit.name}</h1>{less && <p>That counts for “{habit.name}”</p>}</div></div>
          <p className="hb-go"><button type="button" className="btn hb-main" disabled={busy} onClick={e => onDone(habit, !!less, e)}>Done, I’m back</button>{list.length > 1 && <button type="button" className="wk-link" onClick={() => setAt(n => n + 1)}>Something else</button>}</p>
        </div>
      </header>
      <article className="mo-card hb-wait"><h2>Everything else can wait</h2><button type="button" className="wk-link" onClick={onAll}>Show it all anyway</button></article>
    </>
  )
}
