import type {
  CameraState,
  EasingMode,
  Keyframe,
  TransitionMode,
  Viewport,
} from '../types'

const MIN_TRAVEL = 0.0001

export function sortKeyframes(keyframes: Keyframe[]): Keyframe[] {
  return [...keyframes].sort((a, b) => a.time - b.time)
}

export function getProjectDuration(keyframes: Keyframe[]): number {
  if (keyframes.length === 0) {
    return 0
  }

  const last = keyframes[keyframes.length - 1]

  return Math.max(last.time + last.pause, 0)
}

export function getViewAtTime(
  keyframes: Keyframe[],
  time: number,
  easing: EasingMode,
  fallback: Viewport,
): Viewport {
  const state = getCameraStateAtTime(keyframes, time, easing, fallback)

  return {
    lat: state.lat,
    lng: state.lng,
    zoom: state.zoom,
  }
}

export function getCameraStateAtTime(
  keyframes: Keyframe[],
  time: number,
  easing: EasingMode,
  fallback: Viewport,
): CameraState {
  const fallbackState = createFallbackCameraState(fallback, easing)

  if (keyframes.length === 0) {
    return fallbackState
  }

  const duration = getProjectDuration(keyframes)
  const clampedTime = clamp(time, 0, duration)
  const first = keyframes[0]

  if (clampedTime <= first.time + first.pause) {
    return toCameraState(first)
  }

  for (let index = 0; index < keyframes.length - 1; index += 1) {
    const current = keyframes[index]
    const next = keyframes[index + 1]
    const holdEnd = current.time + current.pause

    if (clampedTime <= holdEnd) {
      return toCameraState(current)
    }

    if (clampedTime <= next.time) {
      const travelDuration = Math.max(next.time - holdEnd, MIN_TRAVEL)
      const progress = clamp((clampedTime - holdEnd) / travelDuration, 0, 1)
      const eased = ease(progress, next.transition ?? easing)

      return {
        bearing: lerpAngle(current.bearing, next.bearing, eased),
        lat: lerp(current.lat, next.lat, eased),
        lng: lerp(current.lng, next.lng, eased),
        perspective: lerp(current.perspective, next.perspective, eased),
        tilt: lerp(current.tilt, next.tilt, eased),
        zoom: lerp(current.zoom, next.zoom, eased),
      }
    }
  }

  return toCameraState(keyframes[keyframes.length - 1])
}

export function toViewport(keyframe: Keyframe): Viewport {
  return {
    lat: keyframe.lat,
    lng: keyframe.lng,
    zoom: keyframe.zoom,
  }
}

export function toCameraState(keyframe: Keyframe): CameraState {
  return {
    bearing: keyframe.bearing,
    lat: keyframe.lat,
    lng: keyframe.lng,
    perspective: keyframe.perspective,
    tilt: keyframe.tilt,
    zoom: keyframe.zoom,
  }
}

export function formatTime(time: number): string {
  const safe = Math.max(0, time)
  const minutes = Math.floor(safe / 60)
  const seconds = safe - minutes * 60

  return `${String(minutes).padStart(2, '0')}:${seconds
    .toFixed(1)
    .padStart(4, '0')}`
}

function createFallbackCameraState(
  fallback: Viewport,
  easing: EasingMode,
): CameraState {
  return {
    bearing: 0,
    lat: fallback.lat,
    lng: fallback.lng,
    perspective: 1200,
    tilt: easing === 'linear' ? 10 : 18,
    zoom: fallback.zoom,
  }
}

function ease(progress: number, easing: TransitionMode | EasingMode): number {
  switch (easing) {
    case 'linear':
      return progress
    case 'easeIn':
      return progress * progress * progress
    case 'easeOut':
      return 1 - Math.pow(1 - progress, 3)
    case 'easeInOut':
    default:
      return progress < 0.5
        ? 4 * progress * progress * progress
        : 1 - Math.pow(-2 * progress + 2, 3) / 2
  }
}

function lerp(start: number, end: number, progress: number): number {
  return start + (end - start) * progress
}

function lerpAngle(start: number, end: number, progress: number): number {
  let delta = ((end - start + 540) % 360) - 180

  if (delta === -180) {
    delta = 180
  }

  return start + delta * progress
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(Math.max(value, minimum), maximum)
}
