import test from 'node:test'
import assert from 'node:assert/strict'
import {
  formatTime,
  getCameraStateAtTime,
  getClipSpan,
  getProjectDuration,
  sortKeyframes,
  timelinePosition,
} from '../src/lib/animation.ts'

const frame = {
  bearing: 170, lat: 10, lng: 20, pause: 1, perspective: 1200,
  tilt: 15, time: 0, transition: 'linear', zoom: 4,
}
const next = { ...frame, bearing: -170, lat: 40, time: 3, zoom: 5 }
const camera = (frames, time) => getCameraStateAtTime(frames, time, 'linear', frame)

test('La caméra reste sur le plan avant son départ et après sa pause finale', () => {
  const frames = [frame, next]
  assert.equal(getProjectDuration(frames), 4)
  assert.equal(camera(frames, -1).lat, 10)
  assert.equal(camera(frames, 1).lat, 10)
  assert.equal(camera(frames, 20).lat, 40)
})

test('Le zoom reste fractionnaire et la rotation emprunte le chemin court', () => {
  const middle = camera([frame, next], 2)
  assert.equal(middle.lat, 25)
  assert.equal(middle.zoom, 4.5)
  assert.equal(middle.bearing, 180)
})

test('Un plan commence à son heure même si la pause précédente la dépasse', () => {
  const frames = [{ ...frame, pause: 10 }, next]
  assert.equal(camera(frames, 2.9).lat, 10)
  assert.equal(camera(frames, 3).lat, 40)
  assert.equal(camera(frames, 4).lat, 40)
})

test('La dernière image atteinte gagne les égalités, sans modifier la liste', () => {
  const input = [next, frame, { ...frame, lat: 55 }]
  const sorted = sortKeyframes(input)
  assert.equal(input[0], next)
  assert.equal(camera(sorted, 0).lat, 55)
})

test('Un projet vide conserve le cadrage de secours', () => {
  assert.equal(getProjectDuration([]), 0)
  assert.equal(camera([], 0).zoom, 4)
})

test('Le chronomètre arrondit avant la retenue des minutes', () => {
  assert.equal(formatTime(-1), '00:00.0')
  assert.equal(formatTime(59.94), '00:59.9')
  assert.equal(formatTime(59.96), '01:00.0')
  assert.equal(formatTime(3600.1), '60:00.1')
})

test('Une piste ne déborde pas quand la composition est raccourcie ou vidée', () => {
  assert.deepEqual(getClipSpan(1, 50, 4), { left: 25, width: 75 })
  assert.deepEqual(getClipSpan(-1, 2, 4), { left: 0, width: 50 })
  assert.equal(getClipSpan(0, 4, 0), null)
  assert.equal(getClipSpan(4, 50, 4), null)
  assert.equal(getClipSpan(3, 2, 4), null)
})

test('Un déplacement conserve la durée initiale et reste borné à la piste', () => {
  const rect = { left: 50, width: 440 }
  const position = (x) => timelinePosition(x, rect, 4.4)
  assert.equal(position(10), 0)
  assert.equal(position(700), 4.4)
  assert.equal(position(440).toFixed(1), '3.9')
  assert.equal(timelinePosition(200, { left: 0, width: 0 }, 3), 0)
  assert.equal(timelinePosition(200, rect, 0), 0)
})
