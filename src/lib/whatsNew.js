// What people are told after an update. Newest first. Only for things worth
// knowing about: leave out fixes and tidying. Say what it does for them, in a
// line or two, and which page it's on. Everyone who uses Life OS can read this
// file, so nothing about a person or a business goes in it.
// needs: 'business' is only for people who are in a shared business.
export const UPDATES = [
  { id: '2027-01-01', day: '2027-01-01', items: [
    { page: 'Ask AI', to: '/', text: 'It now reads your milestones, notes and the week ahead, and can move or tick things once you say yes. Tap + and then Ask AI. You can see and change what it knows about you.' },
    { page: 'Insights', to: '/insights', text: 'See how your month went, what stands out, and one thing to do about it.' },
  ] },
  { id: '2026-12-31', day: '2026-12-31', items: [
    { page: 'Dashboard', to: '/', text: 'Tap “How are you today?” and say how much energy you’ve got. On a low day it sorts your list into what’s for today and what can wait.' },
    { page: 'Habits', to: '/habits', text: 'Missed a few days? Come back with one small step. Every tick adds a stamp towards a treat you choose.' },
    { page: 'Books', to: '/books', text: 'Share what you’re reading with a partner, and add books from theirs to your own page.' },
    { page: 'Food', to: '/wellness/food?tab=recipes', under: '/wellness', text: 'Share your recipes with a partner without sharing your week.' },
    { page: 'Sunday reset', to: '/', text: 'A short list to set up your week. It’s on your Dashboard from Sunday morning to Monday night.' },
    { page: 'Settings', to: '/settings#pages', text: 'Hide any pages you don’t use from your menu.' },
  ] },
]

const forYou = (u, { hidden = [], business = false }) => ({ ...u, items: u.items.filter(i => !hidden.includes(i.under || i.to) && (i.needs !== 'business' || business)) })
export const allUpdates = you => UPDATES.map(u => forYou(u, you)).filter(u => u.items.length)
// The ones this person hasn't seen. Somebody new isn't told about what was there when they joined.
export const newFor = (you, seen = [], joined = '') => allUpdates(you).filter(u => !seen.includes(u.id) && u.day >= joined.slice(0, 10))
