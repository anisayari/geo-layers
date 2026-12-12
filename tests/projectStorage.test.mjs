import assert from 'node:assert/strict'
import test from 'node:test'
import { isTimelineValue, loadLocalProject } from '../src/lib/projectStorage.ts'

const demo = () => ({ title: 'Démo', keyframes: [] })
const sanitize = (project) => {
  const ids = project.keyframes.map((frame) => frame.id)
  if (new Set(ids).size !== ids.length) throw new TypeError('Identifiants en double')
  return project
}

test('Un ancien projet rejeté reste récupérable sans sauvegarder la démo', () => {
  const duplicate = JSON.stringify({
    title: 'Brouillon',
    keyframes: [{ id: 'même plan' }, { id: 'même plan' }],
  }, null, 2)
  for (const raw of [duplicate, '{', '']) {
    const startup = loadLocalProject(() => raw, sanitize, demo)
    assert.equal(startup.autosave, false)
    assert.equal(startup.original, raw)
    assert.deepEqual(startup.project, demo())
  }
})

test('Un stockage bloqué ne déclenche aucune sauvegarde', () => {
  const startup = loadLocalProject(() => { throw new Error('Lecture impossible') }, sanitize, demo)
  assert.equal(startup.autosave, false)
  assert.equal(startup.original, null)
})

test('Un projet vide et une première ouverture autorisent la sauvegarde', () => {
  const project = { title: 'Sans plan', keyframes: [] }
  const startup = loadLocalProject(() => JSON.stringify(project), sanitize, demo)
  assert.deepEqual(startup, { project, autosave: true, original: null })
  assert.deepEqual(loadLocalProject(() => null, sanitize, demo), {
    project: demo(), autosave: true, original: null,
  })
})

test('Une durée modifiée doit rester réimportable à la précision du dixième', () => {
  assert.equal(isTimelineValue(0), true)
  assert.equal(isTimelineValue(59.96), true)
  for (const value of [1e15, Number.MAX_VALUE, Number.NaN, Infinity]) {
    assert.equal(isTimelineValue(value), false)
  }
})
