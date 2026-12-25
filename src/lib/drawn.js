// Which drawing stands in for each habit emoji, and what each mood is called.
export const HABIT_PICTURES = [
  ['💧', 'water', 'Water'], ['🏃', 'run', 'Run'], ['💪', 'weights', 'Weights'], ['🧘', 'stretch', 'Stretch'], ['🫧', 'teeth', 'Teeth'],
  ['🛁', 'skincare', 'Skincare'], ['🧴', 'body', 'Body care'], ['📚', 'read', 'Read'], ['🎨', 'art', 'Creative'], ['✍️', 'journal', 'Journal'],
  ['💊', 'pills', 'Supplements'], ['🥤', 'shake', 'Shake'], ['🥗', 'salad', 'Eat well'], ['😴', 'sleep', 'Sleep'], ['🌅', 'morning', 'Morning'],
  ['🧠', 'mind', 'Mind'], ['🎯', 'focus', 'Focus'], ['🌿', 'nature', 'Nature'], ['🎵', 'music', 'Music'],
]
export const MOOD_NAMES = ['', 'Low', 'Meh', 'Okay', 'Good', 'Great']
const bare = e => (e || '').replace(/\uFE0F/g, '')
const FILES = Object.fromEntries(HABIT_PICTURES.map(([emoji, file]) => [bare(emoji), file]))
export const pictureFor = emoji => FILES[bare(emoji)]
