import { useState, type KeyboardEvent, type PointerEvent } from 'react'
import { formatTime, getClipSpan, timelinePosition } from '../lib/animation'
import type { TimelineRow } from '../types'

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

type DragState = {
  keyframeId: string
  duration: number
  mode: 'marker' | 'clip' | 'pause'
  offset: number
  pointerId: number
  rect: DOMRect
}

function keyboardStep(event: KeyboardEvent) {
  if (event.altKey || event.ctrlKey || event.metaKey) return 0
  const direction = event.key === 'ArrowLeft' || event.key === 'ArrowDown'
    ? -1
    : event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 1 : 0
  if (direction) event.preventDefault()
  return direction * (event.shiftKey ? 1 : 0.1)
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
  const [drag, setDrag] = useState<DragState | null>(null)
  // Moving the final marker also changes project duration. Keep the same
  // scale and origin until release, even across intervening React renders.
  const scale = drag?.duration ?? duration
  const safeDuration = Math.max(scale, 0.1)
  const progress = (Math.min(previewTime, safeDuration) / safeDuration) * 100
  const tickCount = Math.min(12, Math.ceil(safeDuration * 10), Math.max(8, Math.ceil(safeDuration)))
  const ticks = Array.from({ length: tickCount + 1 }, (_, index) => ({
    left: (index / tickCount) * 100,
    time: (scale / tickCount) * index,
  }))

  const startDrag = (
    event: PointerEvent<HTMLElement>,
    keyframeId: string | undefined,
    mode: DragState['mode'],
    startTime = 0,
  ) => {
    if (!keyframeId || drag || event.button !== 0 || !event.isPrimary) return
    const stage = event.currentTarget.closest('.ae-timeline-stage')
    const rect = event.currentTarget.closest('.ae-track-row')?.getBoundingClientRect()
    if (!stage || !rect || !rect.width) return

    event.preventDefault()
    event.stopPropagation()
    // Capture on the stable stage. Reordering shots may move a marker in the DOM.
    stage.setPointerCapture(event.pointerId)
    onSelectKeyframe(keyframeId)
    setDrag({
      keyframeId,
      mode,
      pointerId: event.pointerId,
      duration: safeDuration,
      rect,
      offset: mode === 'clip'
        ? timelinePosition(event.clientX, rect, safeDuration) - startTime
        : startTime,
    })
  }

  const moveDrag = (event: PointerEvent) => {
    if (!drag || drag.pointerId !== event.pointerId) return
    const time = timelinePosition(event.clientX, drag.rect, drag.duration)
    const next = roundTime(time - drag.offset)
    if (drag.mode === 'pause') {
      onUpdateKeyframePause(drag.keyframeId, Math.max(0.1, next))
    } else {
      onUpdateKeyframeTime(drag.keyframeId, clamp(next, 0, drag.duration))
    }
  }

  const endDrag = (event: PointerEvent) => {
    if (drag?.pointerId === event.pointerId) setDrag(null)
  }

  const scrubTo = (clientX: number, rect: DOMRect) => {
    if (duration > 0) onTimeChange(roundTime(timelinePosition(clientX, rect, duration)))
  }

  return (
    <section className="timeline-shell ae-timeline" aria-label="Chronologie" tabIndex={-1}>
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

        <div
          className="ae-timeline-stage"
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onLostPointerCapture={endDrag}
        >
          <div
            className="ae-playhead"
            style={{ left: `${progress}%` }}
            aria-hidden="true"
          />

          <div
            className="ae-timeline-ruler"
            role="slider"
            tabIndex={duration > 0 ? 0 : -1}
            aria-label="Position de lecture"
            aria-valuemin={0}
            aria-valuemax={duration}
            aria-valuenow={previewTime}
            aria-valuetext={formatTime(previewTime)}
            onKeyDown={(event) => {
              const step = keyboardStep(event)
              if (step) onTimeChange(clamp(roundTime(previewTime + step), 0, duration))
              if (event.key === 'Home' || event.key === 'End') {
                event.preventDefault()
                onTimeChange(event.key === 'Home' ? 0 : duration)
              }
            }}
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
                  const span = getClipSpan(clip.startTime, clip.endTime, scale)
                  if (!span) return null
                  const resize = clip.resize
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
                        left: `${span.left}%`,
                        width: `${span.width}%`,
                      }}
                      onPointerDown={(event) =>
                        startDrag(event, clip.editableKeyframeId, 'clip', clip.startTime)
                      }
                      onClick={(event) => {
                        if (isEditable) event.stopPropagation()
                      }}
                    >
                      <span>{clip.label}</span>
                      {resize ? (
                        <button
                          className="ae-clip-handle"
                          type="button"
                          onPointerDown={(event) =>
                            startDrag(event, resize.keyframeId, 'pause', clip.startTime)
                          }
                          onClick={() => onSelectKeyframe(resize.keyframeId)}
                          onKeyDown={(event) => {
                            const step = keyboardStep(event)
                            if (step) {
                              onUpdateKeyframePause(
                                resize.keyframeId,
                                Math.max(0, roundTime(resize.pause + step)),
                              )
                            }
                          }}
                          aria-label={`Pause de ${clip.label}, ${formatTime(resize.pause)}`}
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
                      aria-label={`${row.label}, plan à ${formatTime(marker.time)}`}
                      onPointerDown={(event) => startDrag(event, marker.draggableKeyframeId, 'marker')}
                      onKeyDown={(event) => {
                        const step = keyboardStep(event)
                        if (step && marker.draggableKeyframeId) {
                          onUpdateKeyframeTime(marker.draggableKeyframeId, Math.max(0, roundTime(marker.time + step)))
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

function roundTime(value: number): number {
  return Math.round(value * 10) / 10
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(Math.max(value, minimum), maximum)
}
