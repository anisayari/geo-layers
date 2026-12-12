import { useEffect, useRef } from 'react'
import { formatTime } from '../lib/animation'
import type { TimelineClip, TimelineRow } from '../types'

type TimelineProps = {
  duration: number
  isPlaying: boolean
  onSelectKeyframe: (id: string) => void
  onTimeChange: (time: number) => void
  onTogglePlayback: () => void
  onUpdateKeyframePause: (id: string, pause: number) => void
  onUpdateKeyframeTime: (id: string, time: number) => void
  previewTime: number
  rows: TimelineRow[]
  selectedKeyframeId: string | null
}

type DragState =
  | {
      keyframeId: string
      mode: 'marker'
      rect: DOMRect
    }
  | {
      keyframeId: string
      mode: 'clip'
      offsetWithinClip: number
      rect: DOMRect
    }
  | {
      keyframeId: string
      mode: 'pause'
      rect: DOMRect
      startTime: number
    }

export function Timeline({
  duration,
  isPlaying,
  onSelectKeyframe,
  onTimeChange,
  onTogglePlayback,
  onUpdateKeyframePause,
  onUpdateKeyframeTime,
  previewTime,
  rows,
  selectedKeyframeId,
}: TimelineProps) {
  const dragStateRef = useRef<DragState | null>(null)
  const safeDuration = Math.max(duration, 0.1)
  const progress = (Math.min(previewTime, safeDuration) / safeDuration) * 100
  const tickCount = Math.min(60, Math.max(8, Math.ceil(safeDuration)))
  const ticks = Array.from({ length: tickCount + 1 }, (_, index) => {
    const time = (safeDuration / tickCount) * index

    return {
      left: (index / tickCount) * 100,
      time,
    }
  })

  useEffect(() => {
    const handlePointerMove = (event: PointerEvent) => {
      const dragState = dragStateRef.current

      if (dragState == null) {
        return
      }

      const positionTime = timeFromClientX(
        event.clientX,
        dragState.rect,
        safeDuration,
      )

      if (dragState.mode === 'pause') {
        const nextPause = Math.max(0.1, roundTime(positionTime - dragState.startTime))

        onUpdateKeyframePause(dragState.keyframeId, nextPause)
        onTimeChange(dragState.startTime)
        return
      }

      if (dragState.mode === 'clip') {
        const nextTime = clamp(
          roundTime(positionTime - dragState.offsetWithinClip),
          0,
          safeDuration,
        )

        onUpdateKeyframeTime(dragState.keyframeId, nextTime)
        onTimeChange(nextTime)
        return
      }

      const nextTime = clamp(roundTime(positionTime), 0, safeDuration)

      onUpdateKeyframeTime(dragState.keyframeId, nextTime)
      onTimeChange(nextTime)
    }

    const handlePointerUp = () => {
      dragStateRef.current = null
    }

    window.addEventListener('pointermove', handlePointerMove)
    window.addEventListener('pointerup', handlePointerUp)

    return () => {
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerup', handlePointerUp)
    }
  }, [onTimeChange, onUpdateKeyframePause, onUpdateKeyframeTime, safeDuration])

  const scrubTo = (clientX: number, rect: DOMRect) => {
    const time = roundTime(timeFromClientX(clientX, rect, safeDuration))

    onTimeChange(time)
  }

  const startClipDrag = (
    event: React.PointerEvent<HTMLDivElement>,
    clip: TimelineClip,
  ) => {
    if (clip.editableKeyframeId == null) {
      return
    }

    const rect = event.currentTarget.parentElement?.getBoundingClientRect()

    if (rect == null) {
      return
    }

    event.preventDefault()
    event.stopPropagation()
    onSelectKeyframe(clip.editableKeyframeId)
    dragStateRef.current = {
      keyframeId: clip.editableKeyframeId,
      mode: 'clip',
      offsetWithinClip:
        timeFromClientX(event.clientX, rect, safeDuration) - clip.startTime,
      rect,
    }
  }

  const startPauseDrag = (
    event: React.PointerEvent<HTMLButtonElement>,
    clip: TimelineClip,
  ) => {
    if (clip.resizeKeyframeId == null) {
      return
    }

    const rect = event.currentTarget.parentElement?.parentElement?.getBoundingClientRect()

    if (rect == null) {
      return
    }

    event.preventDefault()
    event.stopPropagation()
    onSelectKeyframe(clip.resizeKeyframeId)
    dragStateRef.current = {
      keyframeId: clip.resizeKeyframeId,
      mode: 'pause',
      rect,
      startTime: clip.startTime,
    }
  }

  const startMarkerDrag = (
    event: React.PointerEvent<HTMLButtonElement>,
    keyframeId: string,
  ) => {
    const rect = event.currentTarget.parentElement?.getBoundingClientRect()

    if (rect == null) {
      return
    }

    event.preventDefault()
    event.stopPropagation()
    onSelectKeyframe(keyframeId)
    dragStateRef.current = {
      keyframeId,
      mode: 'marker',
      rect,
    }
  }

  return (
    <section className="timeline-shell ae-timeline">
      <div className="timeline-head ae-timeline-head">
        <div>
          <span className="eyebrow">Render Queue</span>
          <strong>{isPlaying ? 'Preview running' : 'Timeline editor'}</strong>
        </div>
        <div className="timeline-head-actions">
          <button
            className="button button-primary timeline-play-button"
            type="button"
            onClick={onTogglePlayback}
            disabled={duration <= 0}
          >
            {isPlaying ? 'Pause' : 'Play'}
          </button>
        </div>
        <div className="timeline-readout">
          <span>{formatTime(previewTime)}</span>
          <span>{formatTime(duration)}</span>
        </div>
      </div>

      <div className="ae-timeline-frame">
        <div className="ae-timeline-sidebar">
          <div className="ae-timeline-sidebar-head">
            <span>Layer Name</span>
            <span>Type</span>
          </div>
          {rows.map((row) => (
            <div key={row.id} className="ae-layer-row">
              <div className="ae-layer-label">
                <span
                  className="ae-layer-swatch"
                  style={{ backgroundColor: row.color }}
                />
                <strong>{row.label}</strong>
              </div>
              <span className="ae-layer-kind">{row.kind}</span>
            </div>
          ))}
        </div>

        <div className="ae-timeline-stage">
          <div
            className="ae-playhead"
            style={{ left: `${progress}%` }}
            aria-hidden="true"
          />

          <div
            className="ae-timeline-ruler"
            onClick={(event) =>
              scrubTo(event.clientX, event.currentTarget.getBoundingClientRect())
            }
          >
            {ticks.map((tick) => (
              <div
                key={tick.left}
                className="ae-ruler-tick"
                style={{ left: `${tick.left}%` }}
              >
                <span>{formatTime(tick.time)}</span>
              </div>
            ))}
          </div>

          <div className="ae-timeline-rows">
            {rows.map((row) => (
              <div
                key={row.id}
                className="ae-track-row"
                onClick={(event) =>
                  scrubTo(event.clientX, event.currentTarget.getBoundingClientRect())
                }
              >
                <div className="ae-track-grid" />

                {row.clips.map((clip) => {
                  const start = (clip.startTime / safeDuration) * 100
                  const width =
                    ((clip.endTime - clip.startTime) / safeDuration) * 100
                  const isEditable = clip.editableKeyframeId != null
                  const isSelected =
                    clip.selectableKeyframeId != null &&
                    clip.selectableKeyframeId === selectedKeyframeId

                  return (
                    <div
                      key={clip.id}
                      className={`ae-track-clip${
                        isEditable ? ' is-editable' : ''
                      }${isSelected ? ' is-selected' : ''}`}
                      style={{
                        backgroundColor: clip.color,
                        left: `${start}%`,
                        width: `${Math.max(width, 1.1)}%`,
                      }}
                      onPointerDown={(event) => startClipDrag(event, clip)}
                    >
                      <span>{clip.label}</span>
                      {clip.resizeKeyframeId != null ? (
                        <button
                          className="ae-clip-handle"
                          type="button"
                          onPointerDown={(event) => startPauseDrag(event, clip)}
                          aria-label="Resize pause"
                        />
                      ) : null}
                    </div>
                  )
                })}

                {row.markers.map((marker) => {
                  const left = (marker.time / safeDuration) * 100
                  const isActive =
                    marker.selectableKeyframeId != null &&
                    marker.selectableKeyframeId === selectedKeyframeId

                  return (
                    <button
                      key={marker.id}
                      className={`ae-key-marker${isActive ? ' is-active' : ''}${
                        marker.draggableKeyframeId != null ? ' is-draggable' : ''
                      }`}
                      type="button"
                      style={{ left: `${left}%` }}
                      onPointerDown={(event) => {
                        if (marker.draggableKeyframeId != null) {
                          startMarkerDrag(event, marker.draggableKeyframeId)
                        }
                      }}
                      onClick={(event) => {
                        event.stopPropagation()

                        if (marker.selectableKeyframeId != null) {
                          onSelectKeyframe(marker.selectableKeyframeId)
                          return
                        }

                        onTimeChange(marker.time)
                      }}
                    >
                      <span style={{ backgroundColor: marker.color }} />
                    </button>
                  )
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

function timeFromClientX(clientX: number, rect: DOMRect, duration: number): number {
  const ratio = Math.min(Math.max((clientX - rect.left) / rect.width, 0), 1)

  return ratio * duration
}

function roundTime(value: number): number {
  return Math.round(value * 10) / 10
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(Math.max(value, minimum), maximum)
}
