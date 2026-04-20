import { sortKeyframes } from './animation'
import { getCountryAnchorView } from './countries'
import type {
  AnimationPreset,
  AnimationTrack,
  CompiledAnimation,
  CountryAnchor,
  CountryDefinition,
  Keyframe,
  OutlineStyle,
  OutlineTrack,
} from '../types'

export const ANIMATION_PRESETS: AnimationPreset[] = [
  {
    description: 'Vue large, contour pulse, puis cadrage propre sur le pays.',
    id: 'country-reveal',
    name: 'Country Reveal',
    outlineColor: '#8fd66f',
    recommendedBasemapId: 'voyager',
    components: [
      {
        anchor: 'country',
        hold: 0.8,
        id: 'establish',
        kind: 'focus-country',
        label: 'Contexte regional',
        transition: 0,
        zoomOffset: -4.4,
      },
      {
        anchor: 'country',
        hold: 0.5,
        id: 'approach',
        kind: 'focus-country',
        label: 'Approche pays',
        transition: 3.4,
        zoomOffset: -2.1,
      },
      {
        duration: 1.2,
        id: 'outline',
        kind: 'outline-country',
        label: 'Contour pulse',
        pulse: true,
        weight: 4.4,
      },
      {
        anchor: 'country',
        hold: 1.2,
        id: 'focus',
        kind: 'focus-country',
        label: 'Cadre final',
        transition: 2.6,
        zoomOffset: -0.4,
      },
    ],
  },
  {
    description: 'Pan diagonal sur le pays avec contour mis en avant.',
    id: 'diagonal-sweep',
    name: 'Diagonal Sweep',
    outlineColor: '#ff9f43',
    recommendedBasemapId: 'imagery',
    components: [
      {
        anchor: 'north-west',
        hold: 0.4,
        id: 'setup',
        kind: 'focus-country',
        label: 'Angle haut gauche',
        transition: 0,
        zoomOffset: -1.9,
      },
      {
        fromAnchor: 'north-west',
        hold: 0.6,
        id: 'sweep',
        kind: 'orbit-country',
        label: 'Sweep diagonal',
        toAnchor: 'south-east',
        transition: 3.8,
        zoomOffset: -1.2,
      },
      {
        duration: 1.1,
        id: 'outline',
        kind: 'outline-country',
        label: 'Highlight contour',
        pulse: false,
        weight: 3.8,
      },
      {
        anchor: 'country',
        hold: 1,
        id: 'finish',
        kind: 'focus-country',
        label: 'Recentre',
        transition: 2.2,
        zoomOffset: -0.2,
      },
    ],
  },
  {
    description: 'Contour noir moderne puis push plus serre sur la masse du pays.',
    id: 'border-pulse',
    name: 'Border Pulse',
    outlineColor: '#68d391',
    recommendedBasemapId: 'dark',
    components: [
      {
        anchor: 'country',
        hold: 0.5,
        id: 'setup',
        kind: 'focus-country',
        label: 'Cadre pays',
        transition: 0,
        zoomOffset: -1.4,
      },
      {
        duration: 2.2,
        id: 'pulse',
        kind: 'outline-country',
        label: 'Pulse contour',
        pulse: true,
        weight: 4.8,
      },
      {
        duration: 0.8,
        id: 'hold',
        kind: 'hold',
        label: 'Hold',
      },
      {
        anchor: 'country',
        hold: 1.3,
        id: 'detail',
        kind: 'focus-country',
        label: 'Push detail',
        transition: 1.9,
        zoomOffset: 0.6,
      },
    ],
  },
  {
    description: 'Lecture plus dynamique d un cote a l autre avant le focus final.',
    id: 'regional-run',
    name: 'Regional Run',
    outlineColor: '#56ccf2',
    recommendedBasemapId: 'topo',
    components: [
      {
        anchor: 'west',
        hold: 0.4,
        id: 'west',
        kind: 'focus-country',
        label: 'Bord ouest',
        transition: 0,
        zoomOffset: -2,
      },
      {
        fromAnchor: 'west',
        hold: 0.5,
        id: 'cross',
        kind: 'orbit-country',
        label: 'Traverse est',
        toAnchor: 'east',
        transition: 3.2,
        zoomOffset: -1.3,
      },
      {
        duration: 1,
        id: 'outline',
        kind: 'outline-country',
        label: 'Contour actif',
        pulse: true,
        weight: 4,
      },
      {
        anchor: 'country',
        hold: 1.1,
        id: 'close',
        kind: 'focus-country',
        label: 'Focus final',
        transition: 2.3,
        zoomOffset: 0.1,
      },
    ],
  },
]

export function getAnimationPresetById(id: string | null | undefined) {
  return (
    ANIMATION_PRESETS.find((preset) => preset.id === id) ?? ANIMATION_PRESETS[0]
  )
}

export function compileAnimationPreset(
  country: CountryDefinition,
  preset: AnimationPreset,
  outlineColorOverride?: string,
): CompiledAnimation {
  const keyframes: Keyframe[] = []
  const tracks: AnimationTrack[] = []
  const outlineTracks: OutlineTrack[] = []
  let currentTime = 0
  let lastFrame: Keyframe | null = null

  for (const component of preset.components) {
    const trackStart = roundTime(currentTime)

    switch (component.kind) {
      case 'focus-country': {
        const arrivalTime =
          lastFrame == null ? 0 : roundTime(currentTime + component.transition)
        const view = getCountryAnchorView(
          country,
          component.anchor,
          component.zoomOffset,
        )
        const frame = createKeyframe(
          `${preset.id}-${component.id}`,
          component.label,
          arrivalTime,
          component.hold,
          view,
          `${country.name} - ${describeAnchor(component.anchor)}`,
        )

        keyframes.push(frame)
        lastFrame = frame
        currentTime = roundTime(arrivalTime + component.hold)
        tracks.push({
          endTime: currentTime,
          id: component.id,
          kind: component.kind,
          label: component.label,
          startTime: trackStart,
          summary: `${describeAnchor(component.anchor)} - zoom ${view.zoom.toFixed(1)}`,
        })
        break
      }

      case 'orbit-country': {
        if (lastFrame == null) {
          const initialView = getCountryAnchorView(
            country,
            component.fromAnchor,
            component.zoomOffset,
          )
          const frame = createKeyframe(
            `${preset.id}-${component.id}-from`,
            `${component.label} depart`,
            0,
            0,
            initialView,
            `${country.name} - ${describeAnchor(component.fromAnchor)}`,
          )

          keyframes.push(frame)
          lastFrame = frame
        }

        const arrivalTime = roundTime(currentTime + component.transition)
        const targetView = getCountryAnchorView(
          country,
          component.toAnchor,
          component.zoomOffset,
        )
        const frame = createKeyframe(
          `${preset.id}-${component.id}`,
          component.label,
          arrivalTime,
          component.hold,
          targetView,
          `${describeAnchor(component.fromAnchor)} -> ${describeAnchor(
            component.toAnchor,
          )}`,
        )

        keyframes.push(frame)
        lastFrame = frame
        currentTime = roundTime(arrivalTime + component.hold)
        tracks.push({
          endTime: currentTime,
          id: component.id,
          kind: component.kind,
          label: component.label,
          startTime: trackStart,
          summary: `${describeAnchor(component.fromAnchor)} -> ${describeAnchor(
            component.toAnchor,
          )}`,
        })
        break
      }

      case 'hold': {
        if (lastFrame == null) {
          break
        }

        lastFrame.pause = roundTime(lastFrame.pause + component.duration)
        currentTime = roundTime(currentTime + component.duration)
        tracks.push({
          endTime: currentTime,
          id: component.id,
          kind: component.kind,
          label: component.label,
          startTime: trackStart,
          summary: `${component.duration.toFixed(1)}s de pause`,
        })
        break
      }

      case 'outline-country': {
        if (lastFrame == null) {
          break
        }

        const endTime = roundTime(currentTime + component.duration)
        const color = outlineColorOverride ?? component.color ?? preset.outlineColor

        lastFrame.pause = roundTime(lastFrame.pause + component.duration)
        outlineTracks.push({
          color,
          endTime,
          id: component.id,
          pulse: component.pulse,
          startTime: trackStart,
          weight: component.weight,
        })
        currentTime = endTime
        tracks.push({
          endTime,
          id: component.id,
          kind: component.kind,
          label: component.label,
          startTime: trackStart,
          summary: component.pulse
            ? `Pulse ${color.toUpperCase()}`
            : `Contour ${color.toUpperCase()}`,
        })
        break
      }
    }
  }

  return {
    keyframes: sortKeyframes(keyframes),
    outlineTracks,
    tracks,
  }
}

export function getOutlineStyleAtTime(
  outlineTracks: OutlineTrack[],
  time: number,
  fallbackColor: string,
  visible: boolean,
): OutlineStyle {
  if (!visible) {
    return {
      color: fallbackColor,
      fillOpacity: 0,
      opacity: 0,
      weight: 0,
    }
  }

  const active = outlineTracks.find(
    (track) => time >= track.startTime && time <= track.endTime,
  )

  if (active == null) {
    return {
      color: fallbackColor,
      dashArray: '10 8',
      fillOpacity: 0.03,
      opacity: 0.68,
      weight: 3.2,
    }
  }

  const duration = Math.max(active.endTime - active.startTime, 0.1)
  const progress = (time - active.startTime) / duration
  const wave = active.pulse
    ? 0.5 + 0.5 * Math.sin(progress * Math.PI * 6)
    : 0.5

  return {
    color: active.color,
    dashArray: active.pulse ? '14 10' : undefined,
    fillOpacity: 0.04 + wave * 0.05,
    opacity: 0.78 + wave * 0.16,
    weight: active.weight + wave * 1.8,
  }
}

function createKeyframe(
  id: string,
  title: string,
  time: number,
  pause: number,
  view: { lat: number; lng: number; zoom: number },
  note: string,
): Keyframe {
  const tilt = clamp(34 - view.zoom * 2.2, 8, 26)
  const perspective = Math.round(clamp(1000 + (8.5 - view.zoom) * 90, 780, 1800))

  return {
    bearing: 0,
    id,
    lat: view.lat,
    lng: view.lng,
    note,
    pause: roundTime(pause),
    perspective,
    time: roundTime(time),
    tilt,
    title,
    transition: 'easeInOut',
    zoom: view.zoom,
  }
}

function roundTime(value: number): number {
  return Math.round(value * 10) / 10
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(Math.max(value, minimum), maximum)
}

function describeAnchor(anchor: CountryAnchor): string {
  switch (anchor) {
    case 'country':
      return 'centre'
    case 'north':
      return 'nord'
    case 'south':
      return 'sud'
    case 'east':
      return 'est'
    case 'west':
      return 'ouest'
    case 'north-east':
      return 'nord-est'
    case 'north-west':
      return 'nord-ouest'
    case 'south-east':
      return 'sud-est'
    case 'south-west':
      return 'sud-ouest'
  }
}
