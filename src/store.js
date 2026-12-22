import { create } from 'zustand'

export const useApp = create(() => ({
  loaded: 0, ready: false, full: false, no3d: false,
  sound: false,
  found: [],          // ids of X-ray findings
  tray: null,         // aligner slider, null while scroll is in charge
  cutAt: null,        // slice slider, null while scroll is in charge
  clean: 0,           // 0..1
  shade: 1,
  tooth: null,        // FDI number picked in the booking chart
  hover: null,
}))
export const set = useApp.setState
export const get = useApp.getState

// Values that change every frame live outside React.
export const live = {
  v: {}, scroll: 0, vh: 1, aspect: 1.6, phone: false,
  ptr: null, ptrPx: null, par: null, ptrOn: false, ptrUi: false, down: false, moved: 0,
  bite: 0, biteV: 0, intro: 0, yawTo: null, lensTo: null, sweep: 0,
  labels: {}, anchors: {}, now: 0,
}

export const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches

const NAMES = ['central incisor', 'lateral incisor', 'canine', 'first premolar', 'second premolar', 'first molar', 'second molar']
export const toothName = n => {
  const q = Math.floor(n / 10), i = n % 10 - 1
  return `${q < 3 ? 'upper' : 'lower'} ${q === 1 || q === 4 ? 'right' : 'left'} ${NAMES[i]}`
}
export const ALL_TEETH = [1, 2, 3, 4].flatMap(q => [1, 2, 3, 4, 5, 6, 7].map(i => q * 10 + i))
// tooth shades, lightest first, named as on the guide dentists use
export const SHADES = [['B1', '#fcf4e4'], ['A1', '#f6e8cd'], ['A2', '#efdbb5'], ['A3', '#e5ca98'], ['A3.5', '#dab67d']]
