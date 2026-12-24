import { supabase } from './supabase'
import { table, write } from './learning'

const PARTS = [
  ['Ideas', 'What you notice and collect', [
    ['Three rooms I keep going back to', 'A hotel lobby with one huge lamp.\nA café where every chair is different.\nA friend\'s hallway, painted dark on purpose.\n\nWhat they share: one bold thing, and everything else kept quiet.', 'One bold thing per room is enough.', 'Done'],
    ['Why some rooms feel cheap', 'Too many small things.\nOne bright ceiling light.\nCurtains that stop short of the floor.', null, 'In progress'],
  ]],
  ['Try it', 'Small things to do, then tick off', [
    ['Swap one ceiling light for two lamps', 'Take a picture before and after, then add both here with Add pictures.', null, 'Not started'],
    ['Clear one shelf down to three things', null, null, 'Not started'],
  ]],
]
const WELCOME = `This is a sample, so change anything you like.

The coloured tabs along the top are sections. Press + Section to add your own.
Press New entry to start a page. It saves as you type.
Tick an entry when you've finished with it.
Board, at the far right, is an open space for messy thinking.

To remove the sample, press Edit at the top of the page, then Delete.`

const BOARD = [
  { kind: 'text', x: 60, y: 50, w: 640, text: 'What makes a room feel like home?', font: 'hand', ink: '#b83d26' },
  { kind: 'note', x: 60, y: 210, w: 220, text: 'Warm light, low down', colour: '#e8d9b8' },
  { kind: 'note', x: 320, y: 240, w: 220, text: 'Something old next to something new', colour: '#bccaa4' },
  { kind: 'note', x: 190, y: 390, w: 220, text: 'Double-click an empty spot to add a note', colour: '#e8d9b8' },
]

// A small filled-in folder, made in the account of whoever asks for it.
export async function addSample(userId) {
  const track = await write(table('tracks').insert({ user_id: userId, name: 'Sample: Styling a small space', category: 'Creative Skills', why_text: 'To see how a learning folder works', status: 'In progress', private: true, notes_text: 'Ask what people notice first when they walk in.' }).select().single())
  try {
    const modules = await write(table('modules').insert(PARTS.map(([title, description], i) => ({ track_id: track.id, title, description, sort_order: i }))).select())
    const steps = [{ track_id: track.id, module_id: null, title: 'Start here', notes: WELCOME, reflection_notes: null, status: 'In progress', sort_order: 0 }]
    PARTS.forEach(([, , entries], i) => entries.forEach(([title, notes, reflection_notes, status]) => steps.push({ track_id: track.id, module_id: modules.find(m => m.sort_order === i).id, title, notes, reflection_notes, status, sort_order: steps.length })))
    await write(table('steps').insert(steps))
    await write(table('resources').insert([
      { track_id: track.id, title: 'Interaction of Color, Josef Albers', type: 'Book' },
      { track_id: track.id, title: 'In Praise of Shadows, Junichiro Tanizaki', type: 'Book' },
    ]))
    const { error } = await supabase.from('dashboard_layout').upsert({ user_id: userId, view: `board:${track.id}`, card_order: BOARD.map(n => ({ id: crypto.randomUUID(), ...n })) }, { onConflict: 'user_id,view' })
    if (error) throw new Error("The sample didn't finish. Check your connection and try again.")
    return track
  } catch (e) {
    await table('tracks').delete().eq('id', track.id)
    throw e
  }
}
