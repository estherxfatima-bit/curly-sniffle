import { BookOpen, Building2, Calendar, CalendarDays, CheckSquare, Film, GraduationCap, Heart, LayoutDashboard, ListChecks, PiggyBank, Settings, Target, TrendingUp, Users } from 'lucide-react'

// Every page in the menu. keep: can't be hidden. phone: its place along the
// bottom on a phone, where the first four that aren't hidden show.
export const PAGES = [
  { to: '/',          label: 'Dashboard',   icon: LayoutDashboard, section: 'career', keep: true, phone: 1, short: 'Home' },
  { to: '/weekly',    label: 'Weekly',      icon: CalendarDays,    section: 'career', phone: 2, short: 'Week' },
  { to: '/calendar',  label: 'Calendar',    icon: Calendar,        section: 'career'   },
  { to: '/goals',     label: 'Goals',       icon: Target,          section: 'career'   },
  { to: '/business',  label: 'Business',    icon: Building2,       section: 'business' },
  { to: '/habits',    label: 'Habits',      icon: CheckSquare,     section: 'personal', phone: 5 },
  { to: '/content',   label: 'Content',     icon: Film,            section: 'creative', phone: 3 },
  { to: '/finance',   label: 'Finance',     icon: PiggyBank,       section: 'finance', phone: 6 },
  { to: '/wellness',  label: 'Wellness',    icon: Heart,           section: 'wellness', phone: 4 },
  { to: '/books',     label: 'Books',       icon: BookOpen,        section: 'creative' },
  { to: '/learning',  label: 'Learning',    icon: GraduationCap,   section: 'learning' },
  { to: '/bucket-list', label: 'Bucket List', icon: ListChecks,    section: 'personal' },
  { to: '/insights',  label: 'Insights',    icon: TrendingUp,      section: 'career'   },
  { to: '/partners',  label: 'Partners',    icon: Users,           section: 'personal' },
  { to: '/settings',  label: 'Settings',    icon: Settings,        section: 'career', keep: true },
]
export const shownPages = hidden => PAGES.filter(p => p.keep || !hidden.includes(p.to))
export const phonePages = hidden => { const list = shownPages(hidden), bar = list.filter(p => p.phone).sort((a, b) => a.phone - b.phone).slice(0, 4); return { bar, more: list.filter(p => !bar.includes(p)) } }
