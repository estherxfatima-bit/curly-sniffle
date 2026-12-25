import { MOOD_NAMES, pictureFor } from '../../lib/drawn'

// The stamped drawings used for moods, habits and streaks. A habit still keeps
// an emoji in the database; this is the picture each one is shown as.
const YELLOW = ['pills', 'morning'] // already bright enough for dark cards
const Drawn = ({ file, size, alt = '', className = '' }) => <img className={`drawn ${YELLOW.includes(file) ? 'yellow' : ''} ${className}`} src={`/drawn/${file}.webp`} alt={alt} width={size} height={size} style={{ width: size, height: size }} draggable="false" />

export function HabitPicture({ emoji, size = 26 }) {
  const file = pictureFor(emoji)
  return file ? <Drawn file={file} size={size} /> : emoji ? <span style={{ fontSize: size * .7 }}>{emoji}</span> : null
}
export const StreakFlame = ({ size = 18 }) => <Drawn file="flame" size={size} alt="Streak" />
export function MoodPicture({ score, width = 34 }) {
  const n = Math.round(score)
  return MOOD_NAMES[n] ? <img className="drawn drawn-mood" src={`/drawn/mood-${n}.webp`} alt={MOOD_NAMES[n]} style={{ width }} draggable="false" /> : null
}
// A habit's picture beside its name.
export const HabitName = ({ habit, size = 32 }) => <span className="habit-name"><HabitPicture emoji={habit.emoji} size={size} /><span>{habit.name}</span></span>
