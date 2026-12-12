import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type CSSProperties,
} from 'react'
import './App.css'
import { MapCanvas } from './components/MapCanvas'
import { Timeline } from './components/Timeline'
import {
  formatTime,
  getCameraStateAtTime,
  getProjectDuration,
  sortKeyframes,
  toViewport,
} from './lib/animation'
import {
  ANIMATION_PRESETS,
  compileAnimationPreset,
  getAnimationPresetById,
  getOutlineStyleAtTime,
} from './lib/animationPresets'
import { BASEMAPS, getBasemapById } from './lib/basemaps'
import { COUNTRIES, getCountryByName } from './lib/countries'
import { createDefaultProject } from './lib/defaultProject'
import { isTimelineValue, loadLocalProject } from './lib/projectStorage'
import type {
  AnimationTrack,
  BasemapId,
  EasingMode,
  Keyframe,
  OutlineTrack,
  Project,
  TransitionMode,
  TimelineRow,
  ViewMode,
  Viewport,
} from './types'

const MENU_ITEMS = [
  'File',
  'Edit',
  'Composition',
  'Layer',
  'Effect',
  'Animation',
  'View',
  'Window',
  'Help',
] as const

type MenuItem = (typeof MENU_ITEMS)[number]

type MenuAction = {
  disabled?: boolean
  id: string
  label: string
  shortcut?: string
}

const TOOLBAR_ITEMS = ['V', 'H', 'R', 'P', 'T', 'Z']
const WORKSPACE_PANELS = [
  { id: 'map', label: 'Carte' },
  { id: 'frames', label: 'Plans' },
  { id: 'project', label: 'Projet' },
] as const
const TRANSITION_OPTIONS: {
  label: string
  value: TransitionMode
}[] = [
  { label: 'Smooth', value: 'easeInOut' },
  { label: 'Linear', value: 'linear' },
  { label: 'Ease Out', value: 'easeOut' },
  { label: 'Ease In', value: 'easeIn' },
]
const STORAGE_KEY = 'geo-layers-editor-v3'
const initial = loadLocalProject(
  () => typeof window === 'undefined' ? null : window.localStorage.getItem(STORAGE_KEY),
  sanitizeProject,
  createDefaultProject,
)
const INITIAL_PROJECT = initial.project
const INITIAL_COUNTRY = getCountryByName(INITIAL_PROJECT.countryName)
const INITIAL_KEYFRAMES = sortKeyframes(INITIAL_PROJECT.keyframes)
const FALLBACK_VIEW: Viewport = INITIAL_KEYFRAMES[0]
  ? toViewport(INITIAL_KEYFRAMES[0])
  : {
      lat: INITIAL_COUNTRY.center.lat,
      lng: INITIAL_COUNTRY.center.lng,
      zoom: INITIAL_COUNTRY.fitZoom,
    }

function App() {
  const [project, setProject] = useState<Project>(INITIAL_PROJECT)
  const [viewMode, setViewMode] = useState<ViewMode>('edit')
  const [activePanel, setActivePanel] =
    useState<(typeof WORKSPACE_PANELS)[number]['id']>('map')
  const [selectedKeyframeId, setSelectedKeyframeId] = useState<string | null>(
    INITIAL_KEYFRAMES[0]?.id ?? null,
  )
  const [currentView, setCurrentView] = useState<Viewport>(FALLBACK_VIEW)
  const [previewTime, setPreviewTime] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [activeMenu, setActiveMenu] = useState<MenuItem | null>(null)
  const [saveFailed, setSaveFailed] = useState(false)
  const [autosave, setAutosave] = useState(initial.autosave)
  const recovery = autosave ? null : initial.original
  const [menuStatus, setMenuStatus] = useState<string | null>(null)
  const [importMessage, setImportMessage] = useState<string | null>(null)
  const importRef = useRef<HTMLInputElement | null>(null)
  const previewTimeRef = useRef(previewTime)

  const sortedKeyframes = useMemo(
    () => sortKeyframes(project.keyframes),
    [project.keyframes],
  )
  const activeSelectedKeyframeId =
    selectedKeyframeId != null &&
    project.keyframes.some((keyframe) => keyframe.id === selectedKeyframeId)
      ? selectedKeyframeId
      : sortedKeyframes[0]?.id ?? null
  const selectedCountry = useMemo(
    () => getCountryByName(project.countryName),
    [project.countryName],
  )
  const selectedPreset = useMemo(
    () => getAnimationPresetById(project.animationPresetId),
    [project.animationPresetId],
  )
  const selectedBasemap = useMemo(
    () => getBasemapById(project.basemapId),
    [project.basemapId],
  )
  const presetCompilation = useMemo(
    () =>
      compileAnimationPreset(
        selectedCountry,
        selectedPreset,
        project.outlineColor,
      ),
    [project.outlineColor, selectedCountry, selectedPreset],
  )
  const selectedKeyframe = project.keyframes.find(
    (keyframe) => keyframe.id === activeSelectedKeyframeId,
  )
  const duration = useMemo(
    () => getProjectDuration(sortedKeyframes),
    [sortedKeyframes],
  )
  const clampedPreviewTime = Math.min(previewTime, duration)
  const outlineStyle = useMemo(
    () =>
      getOutlineStyleAtTime(
        presetCompilation.outlineTracks,
        clampedPreviewTime,
        project.outlineColor,
        project.showOutline,
      ),
    [
      clampedPreviewTime,
      presetCompilation.outlineTracks,
      project.outlineColor,
      project.showOutline,
    ],
  )
  const cameraState = useMemo(
    () =>
      getCameraStateAtTime(
        sortedKeyframes,
        clampedPreviewTime,
        project.easing,
        FALLBACK_VIEW,
      ),
    [clampedPreviewTime, project.easing, sortedKeyframes],
  )
  const controlledView = sortedKeyframes.length > 0 ? cameraState : currentView
  const playbackActive = isPlaying && duration > 0
  const cameraTransformStyle = useMemo<CSSProperties>(
    () => ({
      ['--camera-bearing' as string]: `${cameraState.bearing.toFixed(1)}deg`,
      ['--camera-perspective' as string]: `${cameraState.perspective.toFixed(0)}px`,
      ['--camera-scale' as string]: (
        1.08 +
        Math.abs(cameraState.tilt) / 100 +
        Math.abs(cameraState.bearing) / 900
      ).toFixed(3),
      ['--camera-tilt' as string]: `${cameraState.tilt.toFixed(1)}deg`,
      ['--camera-y' as string]: `${(cameraState.tilt * 1.35).toFixed(1)}px`,
    }),
    [cameraState],
  )
  const shotsLabel =
    sortedKeyframes.length > 0
      ? `${sortedKeyframes.length} plans`
      : 'Aucun plan'
  const timelineRows = useMemo(
    () =>
      buildTimelineRows(
        sortedKeyframes,
        presetCompilation.tracks,
        presetCompilation.outlineTracks,
        project.showLabels,
        project.showRoute,
        project.outlineColor,
        duration,
      ),
    [
      duration,
      presetCompilation.outlineTracks,
      presetCompilation.tracks,
      project.outlineColor,
      project.showLabels,
      project.showRoute,
      sortedKeyframes,
    ],
  )

  useEffect(() => {
    previewTimeRef.current = clampedPreviewTime
  }, [clampedPreviewTime])

  useEffect(() => {
    if (activeMenu == null) {
      return
    }

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target

      if (!(target instanceof HTMLElement)) {
        setActiveMenu(null)
        return
      }

      if (target.closest('.menu-group') == null) {
        setActiveMenu(null)
      }
    }

    window.addEventListener('pointerdown', handlePointerDown)
    return () => window.removeEventListener('pointerdown', handlePointerDown)
  }, [activeMenu])

  useEffect(() => {
    if (!autosave) return

    const save = () => {
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(project))
        setSaveFailed(false)
      } catch {
        setSaveFailed(true)
      }
    }

    // Batch slider changes and flush the last change when leaving the page.
    const timer = window.setTimeout(save, 150)
    window.addEventListener('pagehide', save)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('pagehide', save)
    }
  }, [autosave, project])

  useEffect(() => {
    if (!playbackActive) {
      return
    }

    const origin = performance.now() - previewTimeRef.current * 1000
    let animationFrame = 0
    let lastCommitted = roundToTenths(previewTimeRef.current)

    const tick = (now: number) => {
      const nextTime = (now - origin) / 1000

      if (nextTime >= duration) {
        setPreviewTime(duration)
        setIsPlaying(false)
        return
      }

      const roundedTime = roundToTenths(nextTime)

      if (roundedTime !== lastCommitted) {
        lastCommitted = roundedTime
        setPreviewTime(roundedTime)
      }

      animationFrame = window.requestAnimationFrame(tick)
    }

    animationFrame = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(animationFrame)
  }, [duration, playbackActive])

  const applyProject = (nextProject: Project) => {
    const nextFrames = sortKeyframes(nextProject.keyframes)
    const firstFrame = nextFrames[0]
    const nextCountry = getCountryByName(nextProject.countryName)

    setProject(nextProject)
    setSelectedKeyframeId(firstFrame?.id ?? null)
    setPreviewTime(0)
    setIsPlaying(false)
    setCurrentView(
      firstFrame
        ? toViewport(firstFrame)
        : {
            lat: nextCountry.center.lat,
            lng: nextCountry.center.lng,
            zoom: nextCountry.fitZoom,
          },
    )
  }

  const updateProject = (updates: Partial<Project>) => {
    setIsPlaying(false)
    setProject((previous) => ({
      ...previous,
      ...updates,
    }))
  }

  const updateKeyframeById = (id: string, updates: Partial<Keyframe>) => {
    if ((updates.time !== undefined && !isTimelineValue(updates.time)) ||
        (updates.pause !== undefined && !isTimelineValue(updates.pause))) {
      setMenuStatus('Durée hors limites. La valeur précédente est conservée.')
      return
    }
    setIsPlaying(false)
    setProject((previous) => ({
      ...previous,
      keyframes: previous.keyframes.map((keyframe) =>
        keyframe.id === id
          ? {
              ...keyframe,
              ...updates,
            }
          : keyframe,
      ),
    }))
  }

  const updateSelectedKeyframe = (updates: Partial<Keyframe>) => {
    if (activeSelectedKeyframeId == null) {
      return
    }

    updateKeyframeById(activeSelectedKeyframeId, updates)
  }

  const applyGeneratedAnimation = (
    countryName: string,
    presetId: string,
    outlineColor: string,
  ) => {
    const country = getCountryByName(countryName)
    const preset = getAnimationPresetById(presetId)
    const compiled = compileAnimationPreset(country, preset, outlineColor)

    applyProject({
      ...project,
      animationPresetId: preset.id,
      countryName: country.name,
      description: `Preset ${preset.name} applique a ${country.name}.`,
      keyframes: compiled.keyframes,
      outlineColor,
    })
  }

  const handleAddKeyframe = () => {
    const newKeyframe: Keyframe = {
      bearing: selectedKeyframe?.bearing ?? roundToTenths(cameraState.bearing),
      id: crypto.randomUUID(),
      lat: currentView.lat,
      lng: currentView.lng,
      note: '',
      perspective:
        selectedKeyframe?.perspective ?? Math.round(cameraState.perspective),
      pause: sortedKeyframes.length > 0 ? 0.8 : 1.6,
      time:
        sortedKeyframes.length > 0
          ? roundToTenths(Math.max(duration + 2.8, previewTimeRef.current + 1.2))
          : 0,
      tilt: selectedKeyframe?.tilt ?? roundToTenths(cameraState.tilt),
      title: `Plan ${project.keyframes.length + 1}`,
      transition: selectedKeyframe?.transition ?? 'easeInOut',
      zoom: currentView.zoom,
    }

    if (!isTimelineValue(newKeyframe.time)) {
      setMenuStatus('Durée hors limites. Réduisez la durée avant d’ajouter un plan.')
      return
    }
    setProject((previous) => ({
      ...previous,
      keyframes: [...previous.keyframes, newKeyframe],
    }))
    setSelectedKeyframeId(newKeyframe.id)
    setPreviewTime(newKeyframe.time)
    setIsPlaying(false)
  }

  const handleDuplicateSelected = () => {
    if (selectedKeyframe == null) {
      return
    }

    const duplicate: Keyframe = {
      ...selectedKeyframe,
      id: crypto.randomUUID(),
      title: `${selectedKeyframe.title} copie`,
      time: roundToTenths(selectedKeyframe.time + 2.4),
    }

    if (!isTimelineValue(duplicate.time)) {
      setMenuStatus('Durée hors limites. Réduisez la durée avant de dupliquer ce plan.')
      return
    }
    setProject((previous) => ({
      ...previous,
      keyframes: [...previous.keyframes, duplicate],
    }))
    setSelectedKeyframeId(duplicate.id)
    setPreviewTime(duplicate.time)
    setIsPlaying(false)
  }

  const handleDeleteSelected = () => {
    if (activeSelectedKeyframeId == null) {
      return
    }

    setProject((previous) => ({
      ...previous,
      keyframes: previous.keyframes.filter(
        (keyframe) => keyframe.id !== activeSelectedKeyframeId,
      ),
    }))
    setIsPlaying(false)
  }

  const handleJumpToSelected = () => {
    if (selectedKeyframe == null) {
      return
    }

    setActivePanel('map')
    setPreviewTime(selectedKeyframe.time)
    setIsPlaying(false)
  }

  const handleSyncSelectedToMap = () => {
    if (selectedKeyframe == null) {
      return
    }

    updateSelectedKeyframe({
      lat: currentView.lat,
      lng: currentView.lng,
      zoom: currentView.zoom,
    })
  }

  const handleApplyCurrentCameraFxToSelected = () => {
    if (selectedKeyframe == null) {
      return
    }

    updateSelectedKeyframe({
      bearing: roundToTenths(cameraState.bearing),
      perspective: Math.round(cameraState.perspective),
      tilt: roundToTenths(cameraState.tilt),
    })
  }

  const handleResetSelectedCameraFx = () => {
    if (selectedKeyframe == null) {
      return
    }

    updateSelectedKeyframe({
      bearing: 0,
      perspective: 1200,
      tilt: 18,
      transition: 'easeInOut',
    })
  }

  const handleMapViewportChange = (view: Viewport) => {
    setCurrentView(view)
  }

  const announceStatus = (message: string) => {
    setMenuStatus(message)
  }

  const handleMapKeyframeUpdate = (
    id: string,
    updates: Pick<Keyframe, 'lat' | 'lng'>,
  ) => {
    updateKeyframeById(id, updates)
    setSelectedKeyframeId(id)
  }

  const handleTimelineChange = (time: number) => {
    setPreviewTime(time)
    setIsPlaying(false)
  }

  const handleTimelineKeyframeTimeChange = (id: string, time: number) => {
    const rounded = Math.max(0, roundToTenths(time))

    updateKeyframeById(id, { time: rounded })
    setSelectedKeyframeId(id)
    setPreviewTime(rounded)
  }

  const handleTimelineKeyframePauseChange = (id: string, pause: number) => {
    const rounded = Math.max(0, roundToTenths(pause))
    const nextFrame =
      project.keyframes.find((keyframe) => keyframe.id === id) ?? null

    updateKeyframeById(id, { pause: rounded })
    setSelectedKeyframeId(id)

    if (nextFrame != null) {
      setPreviewTime(nextFrame.time)
    }
  }

  const handleKeyframeSelect = (id: string) => {
    setSelectedKeyframeId(id)
    const nextFrame = sortedKeyframes.find((keyframe) => keyframe.id === id)

    if (nextFrame != null) {
      setPreviewTime(nextFrame.time)
      setIsPlaying(false)
    }
  }

  const handleTogglePlayback = () => {
    if (duration <= 0) {
      return
    }

    if (clampedPreviewTime >= duration) {
      setPreviewTime(0)
    }

    if (!playbackActive) setActivePanel('map')
    setIsPlaying((previous) => !previous)
  }

  const handleModeChange = (nextMode: ViewMode) => {
    setViewMode(nextMode)
    setIsPlaying(false)
  }

  const handleReturnToStart = () => {
    setPreviewTime(0)
    setIsPlaying(false)
  }

  const handleJumpToNextKeyframe = () => {
    if (sortedKeyframes.length === 0) {
      return
    }

    const currentIndex = sortedKeyframes.findIndex(
      (keyframe) => keyframe.id === activeSelectedKeyframeId,
    )
    const nextKeyframe =
      sortedKeyframes[
        currentIndex >= 0
          ? (currentIndex + 1) % sortedKeyframes.length
          : 0
      ]

    handleKeyframeSelect(nextKeyframe.id)
  }

  const handleRebuildCurrentPreset = () => {
    applyGeneratedAnimation(
      project.countryName,
      project.animationPresetId,
      project.outlineColor,
    )
    announceStatus('Preset reconstruit a partir du pays courant.')
  }

  const handleToggleOverlay = (
    key: 'showRoute' | 'showLabels' | 'showOutline',
    label: string,
  ) => {
    const nextValue = !project[key]

    updateProject({ [key]: nextValue } as Pick<Project, typeof key>)
    announceStatus(`${label} ${nextValue ? 'active' : 'masque'}.`)
  }

  const handleSetOutlineColor = (color: string, label: string) => {
    updateProject({ outlineColor: color })
    announceStatus(`Contour ${label.toLowerCase()}.`)
  }

  const handleFocusRegion = (
    selector: string,
    label: string,
  ) => {
    if (typeof document === 'undefined') {
      return
    }

    window.requestAnimationFrame(() => {
      document.querySelector<HTMLElement>(selector)?.focus({ preventScroll: true })
      announceStatus(`${label} mis au premier plan.`)
    })
  }

  const handleExport = () => {
    downloadJson(JSON.stringify(project, null, 2), toSlug(project.title || 'geo-layers'))
    announceStatus('Projet exporte en JSON.')
  }

  const handleImport = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]

    if (file == null) {
      return
    }

    try {
      const text = await file.text()
      const parsed = JSON.parse(text)
      const nextProject = sanitizeProject(parsed)

      applyProject(nextProject)
      setImportMessage(`Projet importe: ${nextProject.title}`)
      announceStatus(`Import termine: ${nextProject.title}.`)
    } catch {
      setImportMessage('Import impossible. Le JSON ne correspond pas au format attendu.')
      announceStatus('Import impossible.')
    } finally {
      event.target.value = ''
    }
  }

  const handleReset = () => {
    applyProject(createDefaultProject())
    setImportMessage('Projet demo recharge.')
    announceStatus('Projet demo recharge.')
  }

  const handleRequestImport = () => {
    window.setTimeout(() => {
      importRef.current?.click()
    }, 0)
  }

  const handleMenuCommand = (menu: MenuItem, actionId: string) => {
    switch (`${menu}:${actionId}`) {
      case 'File:import':
        handleRequestImport()
        break
      case 'File:export':
        handleExport()
        break
      case 'File:reset':
        handleReset()
        break
      case 'Edit:add':
        handleAddKeyframe()
        break
      case 'Edit:duplicate':
        handleDuplicateSelected()
        break
      case 'Edit:delete':
        handleDeleteSelected()
        break
      case 'Composition:rebuild':
        handleRebuildCurrentPreset()
        break
      case 'Composition:jump-selected':
        handleJumpToSelected()
        break
      case 'Composition:start':
        handleReturnToStart()
        break
      case 'Layer:route':
        handleToggleOverlay('showRoute', 'Trajectoire')
        break
      case 'Layer:labels':
        handleToggleOverlay('showLabels', 'Libelles')
        break
      case 'Layer:outline':
        handleToggleOverlay('showOutline', 'Contour')
        break
      case 'Effect:outline-green':
        handleSetOutlineColor('#8fd66f', 'vert')
        break
      case 'Effect:outline-orange':
        handleSetOutlineColor('#ff9f43', 'orange')
        break
      case 'Effect:outline-cyan':
        handleSetOutlineColor('#56ccf2', 'cyan')
        break
      case 'Animation:play':
        handleTogglePlayback()
        break
      case 'Animation:start':
        handleReturnToStart()
        break
      case 'Animation:next':
        handleJumpToNextKeyframe()
        break
      case 'View:edit':
        handleModeChange('edit')
        break
      case 'View:preview':
        handleModeChange('preview')
        break
      case 'View:frame-selected':
        handleJumpToSelected()
        break
      case 'Window:project':
        handleModeChange('edit')
        setActivePanel('project')
        handleFocusRegion('.control-panel', 'Le panneau projet')
        break
      case 'Window:viewer':
        setActivePanel('map')
        handleFocusRegion('.viewer-shell', 'Le moniteur')
        break
      case 'Window:timeline':
        handleFocusRegion('.timeline-shell', 'La timeline')
        break
      case 'Help:map':
        announceStatus('Carte: clique pour poser le plan actif, drag pour le deplacer.')
        break
      case 'Help:timeline':
        announceStatus('Timeline: drag un clip pour le temps, le handle pour la pause.')
        break
      case 'Help:preview':
        announceStatus('Preview n auto-lance plus la lecture. Utilise Play dans Timeline editor.')
        break
    }

    setActiveMenu(null)
  }

  const menuActions: Record<MenuItem, MenuAction[]> = {
    File: [
      {
        id: 'import',
        label: 'Importer un projet',
        shortcut: 'JSON',
      },
      {
        id: 'export',
        label: 'Exporter le projet',
        shortcut: 'JSON',
      },
      {
        id: 'reset',
        label: 'Recharger la demo',
      },
    ],
    Edit: [
      {
        id: 'add',
        label: 'Ajouter un plan',
        shortcut: 'A',
      },
      {
        id: 'duplicate',
        label: 'Dupliquer la selection',
        disabled: selectedKeyframe == null,
      },
      {
        id: 'delete',
        label: 'Supprimer la selection',
        disabled: selectedKeyframe == null,
      },
    ],
    Composition: [
      {
        id: 'rebuild',
        label: 'Reconstruire le preset',
      },
      {
        id: 'jump-selected',
        label: 'Aller au plan selectionne',
        disabled: selectedKeyframe == null,
      },
      {
        id: 'start',
        label: 'Retour au debut',
      },
    ],
    Layer: [
      {
        id: 'route',
        label: project.showRoute ? 'Masquer la trajectoire' : 'Afficher la trajectoire',
      },
      {
        id: 'labels',
        label: project.showLabels ? 'Masquer les libelles' : 'Afficher les libelles',
      },
      {
        id: 'outline',
        label: project.showOutline ? 'Masquer le contour' : 'Afficher le contour',
      },
    ],
    Effect: [
      {
        id: 'outline-green',
        label: 'Contour vert',
      },
      {
        id: 'outline-orange',
        label: 'Contour orange',
      },
      {
        id: 'outline-cyan',
        label: 'Contour cyan',
      },
    ],
    Animation: [
      {
        id: 'play',
        label: playbackActive ? 'Pause' : 'Play',
        shortcut: 'Space',
        disabled: duration <= 0,
      },
      {
        id: 'start',
        label: 'Image 0',
      },
      {
        id: 'next',
        label: 'Plan suivant',
        disabled: sortedKeyframes.length === 0,
      },
    ],
    View: [
      {
        id: 'edit',
        label: 'Mode Edit',
      },
      {
        id: 'preview',
        label: 'Mode Preview',
      },
      {
        id: 'frame-selected',
        label: 'Cadrer sur le plan actif',
        disabled: selectedKeyframe == null,
      },
    ],
    Window: [
      {
        id: 'project',
        label: 'Focus projet',
      },
      {
        id: 'viewer',
        label: 'Focus rendu',
      },
      {
        id: 'timeline',
        label: 'Focus timeline',
      },
    ],
    Help: [
      {
        id: 'map',
        label: 'Astuce carte',
      },
      {
        id: 'timeline',
        label: 'Astuce timeline',
      },
      {
        id: 'preview',
        label: 'Astuce preview',
      },
    ],
  }

  const projectBrowser = (
    <aside id="panel-frames" className="panel browser-panel effect-panel" aria-label="Plans">
      <div className="panel-titlebar">
        <span>Effect Controls</span>
        <span>{selectedKeyframe != null ? selectedKeyframe.title : shotsLabel}</span>
      </div>

      <section className="panel-section">
        <div className="section-head">
          <span className="eyebrow">Keyframes</span>
          <span className="section-value">{shotsLabel}</span>
        </div>
        <div className="browser-list compact">
          {sortedKeyframes.map((keyframe, index) => (
            <button
              key={keyframe.id}
              className={`browser-row${
                keyframe.id === activeSelectedKeyframeId ? ' is-active' : ''
              }`}
              type="button"
              onClick={() => handleKeyframeSelect(keyframe.id)}
            >
              <span className="browser-icon frame">
                {String(index + 1).padStart(2, '0')}
              </span>
              <div>
                <strong>{keyframe.title}</strong>
                <span>{formatTime(keyframe.time)}</span>
              </div>
            </button>
          ))}
        </div>
      </section>

      <section className="panel-section">
        <div className="section-head">
          <span className="eyebrow">Camera Transform</span>
          <span className="section-value">
            {selectedKeyframe != null
              ? `${selectedKeyframe.bearing.toFixed(0)}deg`
              : 'Selection vide'}
          </span>
        </div>
        {selectedKeyframe != null ? (
          <div className="field-stack">
            <label className="field range-field">
              <div className="field-line">
                <span>Bearing</span>
                <strong>{selectedKeyframe.bearing.toFixed(0)}deg</strong>
              </div>
              <input
                type="range"
                min="-180"
                max="180"
                step="1"
                value={selectedKeyframe.bearing}
                onChange={(event) =>
                  updateSelectedKeyframe({
                    bearing: clamp(
                      parseNumber(event.target.value, selectedKeyframe.bearing),
                      -180,
                      180,
                    ),
                  })
                }
              />
            </label>
            <label className="field range-field">
              <div className="field-line">
                <span>Tilt</span>
                <strong>{selectedKeyframe.tilt.toFixed(0)}deg</strong>
              </div>
              <input
                type="range"
                min="0"
                max="65"
                step="1"
                value={selectedKeyframe.tilt}
                onChange={(event) =>
                  updateSelectedKeyframe({
                    tilt: clamp(
                      parseNumber(event.target.value, selectedKeyframe.tilt),
                      0,
                      65,
                    ),
                  })
                }
              />
            </label>
            <label className="field range-field">
              <div className="field-line">
                <span>Perspective</span>
                <strong>{Math.round(selectedKeyframe.perspective)}px</strong>
              </div>
              <input
                type="range"
                min="600"
                max="2200"
                step="10"
                value={selectedKeyframe.perspective}
                onChange={(event) =>
                  updateSelectedKeyframe({
                    perspective: clamp(
                      parseNumber(event.target.value, selectedKeyframe.perspective),
                      600,
                      2200,
                    ),
                  })
                }
              />
            </label>
            <div className="button-grid">
              <button
                className="button button-secondary"
                type="button"
                onClick={handleApplyCurrentCameraFxToSelected}
              >
                Reprendre la preview
              </button>
              <button
                className="button button-secondary"
                type="button"
                onClick={handleResetSelectedCameraFx}
              >
                Reset camera FX
              </button>
            </div>
          </div>
        ) : (
          <p className="helper-text">
            Selectionne un plan pour regler sa rotation et sa perspective.
          </p>
        )}
      </section>

      <section className="panel-section">
        <div className="section-head">
          <span className="eyebrow">Transition</span>
          <span className="section-value">
            {selectedKeyframe != null ? selectedKeyframe.transition : 'Smooth'}
          </span>
        </div>
        {selectedKeyframe != null ? (
          <div className="field-stack">
            <div className="field-grid">
              <label className="field">
                <span>Time</span>
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={selectedKeyframe.time}
                  onChange={(event) =>
                    updateSelectedKeyframe({
                      time: Math.max(
                        0,
                        parseNumber(event.target.value, selectedKeyframe.time),
                      ),
                    })
                  }
                />
              </label>
              <label className="field">
                <span>Pause</span>
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={selectedKeyframe.pause}
                  onChange={(event) =>
                    updateSelectedKeyframe({
                      pause: Math.max(
                        0,
                        parseNumber(event.target.value, selectedKeyframe.pause),
                      ),
                    })
                  }
                />
              </label>
            </div>
            <label className="field">
              <span>Transition Type</span>
              <select
                value={selectedKeyframe.transition}
                onChange={(event) =>
                  updateSelectedKeyframe({
                    transition: event.target.value as TransitionMode,
                  })
                }
              >
                {TRANSITION_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        ) : null}
      </section>

      <section className="panel-section">
        <div className="section-head">
          <span className="eyebrow">Preset Steps</span>
          <span className="section-value">{presetCompilation.tracks.length} tracks</span>
        </div>
        <div className="browser-list compact">
          {presetCompilation.tracks.map((track) => (
            <div key={track.id} className="browser-row static">
              <span className="browser-icon accent">
                {track.kind[0].toUpperCase()}
              </span>
              <div>
                <strong>{track.label}</strong>
                <span>
                  {formatTime(track.startTime)} {'->'} {formatTime(track.endTime)}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="panel-section">
        <div className="section-head">
          <span className="eyebrow">Composition</span>
          <span className="section-value">3D map stage</span>
        </div>
        <div className="browser-list compact">
          <div className="browser-row static">
            <span className="browser-icon">M</span>
            <div>
              <strong>{selectedBasemap.name}</strong>
              <span>Basemap stack</span>
            </div>
          </div>
          <div className="browser-row static">
            <span className="browser-icon">P</span>
            <div>
              <strong>{selectedPreset.name}</strong>
              <span>Preset controller</span>
            </div>
          </div>
          <div className="browser-row static">
            <span className="browser-icon">G</span>
            <div>
              <strong>{selectedCountry.name}</strong>
              <span>Country matte</span>
            </div>
          </div>
        </div>
      </section>
    </aside>
  )
  const viewerPanel = (
    <section id="panel-map" className="viewer-shell" aria-label="Carte" tabIndex={-1}>
      <div className="viewer-tabs">
        <button className="viewer-tab is-active" type="button">
          Composition 3D Landscape
        </button>
        <button className="viewer-tab" type="button">
          Footage
        </button>
        <button className="viewer-tab" type="button">
          Layer
        </button>
      </div>

      <div className="viewer-meta">
        <span>Preview Monitor</span>
        <span>Renderer: Classic 3D</span>
        <span>{selectedCountry.name}</span>
      </div>

      <div className="viewer-stage-shell">
        <div className={`render-surface${viewMode === 'preview' ? ' is-preview' : ''}`}>
          <div className="render-stage">
            <div className="map-stage-perspective" style={cameraTransformStyle}>
              <div className="map-stage map-stage-composition">
                <MapCanvas
                  basemap={selectedBasemap}
                  controlledView={controlledView}
                  country={selectedCountry}
                  interactive={viewMode === 'edit' && !playbackActive}
                  keyframes={sortedKeyframes}
                  onSelectKeyframe={handleKeyframeSelect}
                  onUpdateKeyframe={handleMapKeyframeUpdate}
                  onViewportChange={handleMapViewportChange}
                  outlineStyle={outlineStyle}
                  selectedKeyframeId={activeSelectedKeyframeId}
                  showLabels={project.showLabels}
                  showRoute={project.showRoute}
                />
              </div>
            </div>
            <div className="map-crosshair" aria-hidden="true">
              <span />
              <span />
            </div>
            <div className="map-panel map-panel-top">
              <div>
                <span className="eyebrow">Country</span>
                <strong>{selectedCountry.name}</strong>
              </div>
              <div>
                <span className="eyebrow">Basemap</span>
                <strong>{selectedBasemap.name}</strong>
              </div>
              <div>
                <span className="eyebrow">Zoom</span>
                <strong>{cameraState.zoom.toFixed(2)}</strong>
              </div>
              <div>
                <span className="eyebrow">Bearing</span>
                <strong>{cameraState.bearing.toFixed(0)}deg</strong>
              </div>
              <div>
                <span className="eyebrow">Tilt</span>
                <strong>{cameraState.tilt.toFixed(0)}deg</strong>
              </div>
            </div>
            <div className="map-panel map-panel-bottom">
              <span>{selectedPreset.name}</span>
              <span>{selectedPreset.description}</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
  const controlPanel = (
    <aside id="panel-project" className="panel control-panel" aria-label="Projet" tabIndex={-1}>
      <div className="panel-titlebar">
        <span>Edit</span>
        <span>{selectedKeyframe != null ? selectedKeyframe.title : 'Preview'}</span>
      </div>

      <section className="panel-section basemap-panel-section">
        <div className="section-head">
          <span className="eyebrow">Basemap Library</span>
          <span className="section-value">{selectedBasemap.name}</span>
        </div>
        <div className="basemap-rail">
          {BASEMAPS.map((basemap) => (
            <button
              key={basemap.id}
              className={`basemap-card basemap-card-compact${
                basemap.id === project.basemapId ? ' is-active' : ''
              }`}
              type="button"
              onClick={() => updateProject({ basemapId: basemap.id })}
            >
              <img
                className="basemap-thumb"
                src={basemap.previewUrl}
                alt=""
                loading="lazy"
              />
              <div className="library-meta">
                <strong>{basemap.name}</strong>
                <span>{basemap.description}</span>
              </div>
            </button>
          ))}
        </div>
      </section>

      <section className="panel-section">
        <div className="section-head">
          <span className="eyebrow">Project</span>
          <span className="section-value">{selectedCountry.name}</span>
        </div>
        <div className="field-stack">
          <label className="field">
            <span>Title</span>
            <input
              value={project.title}
              onChange={(event) => updateProject({ title: event.target.value })}
            />
          </label>
          <label className="field">
            <span>Description</span>
            <textarea
              rows={3}
              value={project.description}
              onChange={(event) =>
                updateProject({ description: event.target.value })
              }
            />
          </label>
        </div>
      </section>

      <section className="panel-section">
        <div className="section-head">
          <span className="eyebrow">Playback</span>
          <span className="section-value">{formatTime(clampedPreviewTime)}</span>
        </div>
        <div className="field-stack">
          <label className="toggle-field">
            <input
              checked={project.showRoute}
              type="checkbox"
              onChange={(event) =>
                updateProject({ showRoute: event.target.checked })
              }
            />
            <span>Afficher la trajectoire</span>
          </label>
          <label className="toggle-field">
            <input
              checked={project.showLabels}
              type="checkbox"
              onChange={(event) =>
                updateProject({ showLabels: event.target.checked })
              }
            />
            <span>Afficher les libelles</span>
          </label>
          <label className="toggle-field">
            <input
              checked={project.showOutline}
              type="checkbox"
              onChange={(event) =>
                updateProject({ showOutline: event.target.checked })
              }
            />
            <span>Afficher le contour pays</span>
          </label>
          <label className="field">
            <span>Interpolation</span>
            <select
              value={project.easing}
              onChange={(event) =>
                updateProject({
                  easing: event.target.value as EasingMode,
                })
              }
            >
              <option value="easeInOut">Smooth</option>
              <option value="linear">Lineaire</option>
            </select>
          </label>
        </div>
      </section>

      <section className="panel-section">
        <div className="section-head">
          <span className="eyebrow">Scene</span>
          <span className="section-value">{selectedPreset.name}</span>
        </div>
        <div className="field-stack">
          <label className="field">
            <span>Country</span>
            <select
              value={project.countryName}
              onChange={(event) =>
                applyGeneratedAnimation(
                  event.target.value,
                  project.animationPresetId,
                  project.outlineColor,
                )
              }
            >
              {COUNTRIES.map((country) => (
                <option key={country.id} value={country.name}>
                  {country.name}
                </option>
              ))}
            </select>
          </label>
          <div className="inline-pair">
            <label className="field field-color">
              <span>Outline</span>
              <input
                type="color"
                value={project.outlineColor}
                onChange={(event) =>
                  updateProject({ outlineColor: event.target.value })
                }
              />
            </label>
            <div className="country-facts">
              <span>Fit zoom</span>
              <strong>{selectedCountry.fitZoom.toFixed(1)}</strong>
            </div>
          </div>
        </div>
      </section>

      <section className="panel-section">
        <div className="section-head">
          <span className="eyebrow">Animation Presets</span>
          <span className="section-value">
            {selectedPreset.components.length} steps
          </span>
        </div>
        <div className="preset-list">
          {ANIMATION_PRESETS.map((preset) => (
            <button
              key={preset.id}
              className={`preset-card${
                preset.id === project.animationPresetId ? ' is-active' : ''
              }`}
              type="button"
              onClick={() =>
                applyGeneratedAnimation(
                  project.countryName,
                  preset.id,
                  preset.outlineColor,
                )
              }
            >
              <div className="library-meta">
                <strong>{preset.name}</strong>
                <span>{preset.description}</span>
              </div>
              <small>{preset.components.length} steps</small>
            </button>
          ))}
        </div>
      </section>

      <section className="panel-section">
        <div className="section-head">
          <span className="eyebrow">Actions</span>
          <span className="section-value">Edit timeline</span>
        </div>
        <div className="button-grid">
          <button
            className="button button-primary"
            type="button"
            onClick={handleAddKeyframe}
          >
            Ajouter depuis la carte
          </button>
          <button
            className="button button-secondary"
            type="button"
            onClick={handleDuplicateSelected}
            disabled={selectedKeyframe == null}
          >
            Dupliquer le plan
          </button>
          <button
            className="button button-secondary"
            type="button"
            onClick={handleSyncSelectedToMap}
            disabled={selectedKeyframe == null}
          >
            Relever la vue courante
          </button>
          <button
            className="button button-secondary"
            type="button"
            onClick={handleJumpToSelected}
            disabled={selectedKeyframe == null}
          >
            Aller au plan
          </button>
          <button
            className="button button-secondary"
            type="button"
            onClick={handleExport}
          >
            Export JSON
          </button>
          {recovery !== null && (
            <>
              <button
                className="button button-secondary"
                type="button"
                onClick={() => downloadJson(recovery, 'geo-layers-original')}
              >
                Récupérer l’original
              </button>
              <button
                className="button button-danger"
                type="button"
                onClick={() => {
                  if (window.confirm('Remplacer la sauvegarde locale illisible par le projet affiché ?')) {
                    setAutosave(true)
                  }
                }}
              >
                Remplacer la sauvegarde
              </button>
            </>
          )}
          <button
            className="button button-secondary"
            type="button"
            onClick={() => importRef.current?.click()}
          >
            Import JSON
          </button>
          <button
            className="button button-secondary"
            type="button"
            onClick={handleReset}
          >
            Recharger la demo
          </button>
          <button
            className="button button-danger"
            type="button"
            onClick={handleDeleteSelected}
            disabled={selectedKeyframe == null}
          >
            Supprimer le plan
          </button>
        </div>
        <input
          ref={importRef}
          className="hidden-input"
          type="file"
          accept="application/json"
          onChange={handleImport}
        />
        {recovery !== null && (
          <p className="helper-text" role="alert">
            Le projet local est illisible. La sauvegarde automatique est suspendue.
            Récupérez l’original avant de le remplacer.
          </p>
        )}
        {importMessage != null ? (
          <p className="helper-text">{importMessage}</p>
        ) : (
          <p className="helper-text">
            Drag un marker sur la carte. Drag un clip ou son handle dans la timeline.
          </p>
        )}
      </section>

      <section className="panel-section">
        <div className="section-head">
          <span className="eyebrow">Keyframe Inspector</span>
          <span className="section-value">
            {selectedKeyframe != null ? selectedKeyframe.title : 'Selection vide'}
          </span>
        </div>
        {selectedKeyframe != null ? (
          <div className="field-stack">
            <label className="field">
              <span>Nom du plan</span>
              <input
                value={selectedKeyframe.title}
                onChange={(event) =>
                  updateSelectedKeyframe({ title: event.target.value })
                }
              />
            </label>
            <div className="field-grid">
              <label className="field">
                <span>Time</span>
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={selectedKeyframe.time}
                  onChange={(event) =>
                    updateSelectedKeyframe({
                      time: Math.max(
                        0,
                        parseNumber(event.target.value, selectedKeyframe.time),
                      ),
                    })
                  }
                />
              </label>
              <label className="field">
                <span>Pause</span>
                <input
                  type="number"
                  min="0"
                  step="0.1"
                  value={selectedKeyframe.pause}
                  onChange={(event) =>
                    updateSelectedKeyframe({
                      pause: Math.max(
                        0,
                        parseNumber(event.target.value, selectedKeyframe.pause),
                      ),
                    })
                  }
                />
              </label>
            </div>
            <div className="field-grid">
              <label className="field">
                <span>Latitude</span>
                <input
                  type="number"
                  step="0.0001"
                  value={selectedKeyframe.lat}
                  onChange={(event) =>
                    updateSelectedKeyframe({
                      lat: parseNumber(event.target.value, selectedKeyframe.lat),
                    })
                  }
                />
              </label>
              <label className="field">
                <span>Longitude</span>
                <input
                  type="number"
                  step="0.0001"
                  value={selectedKeyframe.lng}
                  onChange={(event) =>
                    updateSelectedKeyframe({
                      lng: parseNumber(event.target.value, selectedKeyframe.lng),
                    })
                  }
                />
              </label>
            </div>
            <label className="field">
              <span>Zoom</span>
              <input
                type="number"
                min="2"
                max="18"
                step="0.1"
                value={selectedKeyframe.zoom}
                onChange={(event) =>
                  updateSelectedKeyframe({
                    zoom: clamp(
                      parseNumber(event.target.value, selectedKeyframe.zoom),
                      2,
                      18,
                    ),
                  })
                }
              />
            </label>
            <label className="field">
              <span>Note shot</span>
              <textarea
                rows={4}
                value={selectedKeyframe.note}
                onChange={(event) =>
                  updateSelectedKeyframe({ note: event.target.value })
                }
              />
            </label>
          </div>
        ) : (
          <p className="helper-text">
            Deplace la carte puis capture un premier plan.
          </p>
        )}
      </section>
    </aside>
  )

  return (
    <div className={`app-shell${viewMode === 'preview' ? ' is-preview' : ''}`}>
      <div className="app-menu-bar">
        <div className="menu-items">
          {MENU_ITEMS.map((item) => (
            <div
              key={item}
              className="menu-group"
              onKeyDown={(event) => {
                if (event.key === 'Escape' && activeMenu === item) {
                  setActiveMenu(null)
                  event.currentTarget.querySelector('button')?.focus()
                }
              }}
            >
              <button
                className={`menu-button${activeMenu === item ? ' is-open' : ''}`}
                aria-expanded={activeMenu === item}
                type="button"
                onClick={() =>
                  setActiveMenu((previous) => (previous === item ? null : item))
                }
              >
                {item}
              </button>
              {activeMenu === item ? (
                <div className="menu-dropdown">
                  {menuActions[item].map((entry) => (
                    <button
                      key={entry.label}
                      className="menu-dropdown-item"
                      type="button"
                      onClick={() => handleMenuCommand(item, entry.id)}
                      disabled={entry.disabled}
                    >
                      <span>{entry.label}</span>
                      {entry.shortcut != null ? (
                        <small>{entry.shortcut}</small>
                      ) : null}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
          ))}
        </div>
        <span className="menu-status" role="status">
          {recovery !== null
            ? 'Sauvegarde suspendue. Récupérez l’original dans le panneau Export JSON.'
            : saveFailed || !autosave
              ? 'Sauvegarde locale indisponible. Exportez votre projet en JSON.'
              : menuStatus ?? project.title}
        </span>
      </div>

      <header className="app-toolbar">
        <div className="toolbar-tools" aria-label="Primary tools">
          {TOOLBAR_ITEMS.map((item) => (
            <button key={item} className="toolbar-tool" type="button">
              {item}
            </button>
          ))}
        </div>

        <div className="toolbar-title">
          <strong>Composition 3D Landscape</strong>
          <span>
            {selectedPreset.name} - {selectedCountry.name}
          </span>
        </div>

        <div className="topbar-actions">
          <div className="metric">
            <span>Country</span>
            <strong>{selectedCountry.name}</strong>
          </div>
          <div className="metric">
            <span>Preset</span>
            <strong>{selectedPreset.name}</strong>
          </div>
          <div className="metric">
            <span>Duration</span>
            <strong>{formatTime(duration)}</strong>
          </div>
          <div className="mode-toggle" role="group" aria-label="View mode">
            {(['edit', 'preview'] as const).map((mode) => (
              <button
                key={mode}
                aria-pressed={viewMode === mode}
                className={`mode-toggle-button${
                  viewMode === mode ? ' is-active' : ''
                }`}
                type="button"
                onClick={() => handleModeChange(mode)}
              >
                {mode === 'edit' ? 'Edit' : 'Preview'}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="workspace workspace-ae" data-panel={activePanel}>
        <nav className="workspace-panels" aria-label="Panneaux de montage">
          {WORKSPACE_PANELS.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              aria-controls={`panel-${id}`}
              aria-pressed={activePanel === id}
              onClick={() => setActivePanel(id)}
            >
              {label}
            </button>
          ))}
        </nav>
        {projectBrowser}
        {viewerPanel}
        {controlPanel}
      </main>

      <Timeline
        duration={duration}
        isPlaying={playbackActive}
        onSelectKeyframe={handleKeyframeSelect}
        onTimeChange={handleTimelineChange}
        onTogglePlayback={handleTogglePlayback}
        onUpdateKeyframePause={handleTimelineKeyframePauseChange}
        onUpdateKeyframeTime={handleTimelineKeyframeTimeChange}
        previewTime={clampedPreviewTime}
        rows={timelineRows}
        selectedKeyframeId={activeSelectedKeyframeId}
      />
    </div>
  )
}

export default App

function downloadJson(text: string, name: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `${name}.json`
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function sanitizeProject(input: unknown): Project {
  const fallback = createDefaultProject()

  if (input == null || typeof input !== 'object') {
    throw new TypeError('Projet invalide')
  }

  const candidate = input as Partial<Record<keyof Project, unknown>>
  if (!Array.isArray(candidate.keyframes)) {
    throw new TypeError('Liste de plans manquante')
  }

  const keyframes = candidate.keyframes.map(sanitizeKeyframe)
  if (new Set(keyframes.map((frame) => frame.id)).size !== keyframes.length) {
    throw new TypeError('Identifiants de plans en double')
  }

  const country = getCountryByName(
    typeof candidate.countryName === 'string'
      ? candidate.countryName
      : fallback.countryName,
  )
  const preset = getAnimationPresetById(
    typeof candidate.animationPresetId === 'string'
      ? candidate.animationPresetId
      : fallback.animationPresetId,
  )
  const outlineColor = isHexColor(candidate.outlineColor)
    ? candidate.outlineColor
    : preset.outlineColor

  return {
    animationPresetId: preset.id,
    basemapId: isBasemapId(candidate.basemapId)
      ? candidate.basemapId
      : preset.recommendedBasemapId ?? fallback.basemapId,
    countryName: country.name,
    description:
      typeof candidate.description === 'string' && candidate.description.trim()
        ? candidate.description
        : `Preset ${preset.name} applique a ${country.name}.`,
    easing: candidate.easing === 'linear' ? 'linear' : 'easeInOut',
    keyframes: sortKeyframes(keyframes),
    outlineColor,
    showLabels:
      typeof candidate.showLabels === 'boolean'
        ? candidate.showLabels
        : fallback.showLabels,
    showOutline:
      typeof candidate.showOutline === 'boolean'
        ? candidate.showOutline
        : fallback.showOutline,
    showRoute:
      typeof candidate.showRoute === 'boolean'
        ? candidate.showRoute
        : fallback.showRoute,
    title:
      typeof candidate.title === 'string' && candidate.title.trim()
        ? candidate.title
        : fallback.title,
  }
}

function sanitizeKeyframe(input: unknown, index: number): Keyframe {
  if (input == null || typeof input !== 'object') {
    throw new TypeError('Plan invalide')
  }

  const candidate = input as Partial<Record<keyof Keyframe, unknown>>
  for (const field of [candidate.lat, candidate.lng]) {
    if (
      (typeof field === 'string' && !field.trim()) ||
      !Number.isFinite(parseNumber(field, Number.NaN))
    ) {
      throw new TypeError('Coordonnées manquantes ou invalides')
    }
  }
  for (const field of [candidate.time, candidate.pause]) {
    if (field !== undefined && !isTimelineValue(parseNumber(field, Number.NaN))) {
      throw new TypeError('Durée invalide')
    }
  }

  const fallbackTitle = `Plan ${index + 1}`

  return {
    bearing: clamp(parseNumber(candidate.bearing, 0), -180, 180),
    id:
      typeof candidate.id === 'string' && candidate.id.trim()
        ? candidate.id
        : `import-${index + 1}`,
    lat: clamp(parseNumber(candidate.lat, 46.2276), -85, 85),
    lng: clamp(parseNumber(candidate.lng, 2.2137), -180, 180),
    note: typeof candidate.note === 'string' ? candidate.note : '',
    pause: Math.max(0, roundToTenths(parseNumber(candidate.pause, 1.2))),
    perspective: clamp(parseNumber(candidate.perspective, 1200), 600, 2200),
    time: Math.max(0, roundToTenths(parseNumber(candidate.time, index * 2.4))),
    tilt: clamp(parseNumber(candidate.tilt, 18), 0, 65),
    title:
      typeof candidate.title === 'string' && candidate.title.trim()
        ? candidate.title
        : fallbackTitle,
    transition: isTransitionMode(candidate.transition)
      ? candidate.transition
      : 'easeInOut',
    zoom: clamp(parseNumber(candidate.zoom, 5.2), 2, 18),
  }
}

function buildTimelineRows(
  keyframes: Keyframe[],
  tracks: AnimationTrack[],
  outlineTracks: OutlineTrack[],
  showLabels: boolean,
  showRoute: boolean,
  outlineColor: string,
  duration: number,
): TimelineRow[] {
  const visibleDuration = Math.max(duration, 0.1)
  const markers = keyframes.map((keyframe) => ({
    color: '#d58ad0',
    draggableKeyframeId: keyframe.id,
    id: `marker-${keyframe.id}`,
    selectableKeyframeId: keyframe.id,
    time: keyframe.time,
  }))
  const holdClips = keyframes.map((keyframe, index) => ({
    color: '#b86ab3',
    editableKeyframeId: keyframe.id,
    // The following shot wins on overlap. Keep the configured pause in the
    // resize control even when only a shorter portion is visible.
    endTime: Math.min(
      keyframes[index + 1]?.time ?? visibleDuration,
      keyframe.time + Math.max(keyframe.pause, 0.1),
    ),
    id: `camera-hold-${keyframe.id}`,
    label: `${String(index + 1).padStart(2, '0')} ${keyframe.title}`,
    resize: { keyframeId: keyframe.id, pause: keyframe.pause },
    selectableKeyframeId: keyframe.id,
    startTime: keyframe.time,
  }))
  const moveClips = keyframes.slice(1).map((keyframe, index) => {
    const previous = keyframes[index]
    return {
      color: '#5a87dd',
      endTime: keyframe.time,
      id: `camera-move-${previous.id}-${keyframe.id}`,
      label: `${previous.title} -> ${keyframe.title}`,
      startTime: previous.time + previous.pause,
    }
  })
  const rows: TimelineRow[] = [
    {
      clips: holdClips,
      color: '#b86ab3',
      id: 'camera-position',
      kind: 'camera',
      label: 'Camera Position',
      markers,
    },
    {
      clips: moveClips,
      color: '#5a87dd',
      id: 'camera-motion',
      kind: 'camera',
      label: 'Camera Motion',
      markers,
    },
    {
      clips: outlineTracks.map((track, index) => ({
        color: track.color,
        endTime: track.endTime,
        id: `outline-${track.id}`,
        label: index === 0 ? 'Country matte' : `Outline ${index + 1}`,
        startTime: track.startTime,
      })),
      color: outlineColor,
      id: 'country-outline',
      kind: 'effect',
      label: 'Country Outline',
      markers: [],
    },
  ]

  if (showRoute) {
    rows.push({
      clips: [
        {
          color: '#d88746',
          endTime: visibleDuration,
          id: 'route-overlay',
          label: 'Route visible',
          startTime: 0,
        },
      ],
      color: '#d88746',
      id: 'route-row',
      kind: 'overlay',
      label: 'Route Overlay',
      markers: [],
    })
  }

  if (showLabels) {
    rows.push({
      clips: [
        {
          color: '#6e98ff',
          endTime: visibleDuration,
          id: 'labels-overlay',
          label: 'Labels visible',
          startTime: 0,
        },
      ],
      color: '#6e98ff',
      id: 'labels-row',
      kind: 'overlay',
      label: 'Labels Overlay',
      markers: [],
    })
  }

  tracks.forEach((track) => {
    rows.push({
      clips: [
        {
          color:
            track.kind === 'focus-country'
              ? '#3e6fbd'
              : track.kind === 'orbit-country'
                ? '#5f8eea'
                : track.kind === 'outline-country'
                  ? outlineColor
                  : '#757575',
          endTime: track.endTime,
          id: `preset-${track.id}`,
          label: track.summary,
          startTime: track.startTime,
        },
      ],
      color:
        track.kind === 'outline-country'
          ? outlineColor
          : track.kind === 'hold'
            ? '#757575'
            : '#4d78c9',
      id: `preset-row-${track.id}`,
      kind: 'preset',
      label: track.label,
      markers: [],
    })
  })

  return rows
}

function isBasemapId(value: unknown): value is BasemapId {
  return typeof value === 'string' && BASEMAPS.some((basemap) => basemap.id === value)
}

function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value)
}

function isTransitionMode(value: unknown): value is TransitionMode {
  return (
    value === 'linear' ||
    value === 'easeInOut' ||
    value === 'easeIn' ||
    value === 'easeOut'
  )
}

function parseNumber(value: unknown, fallback: number): number {
  const candidate =
    typeof value === 'number'
      ? value
      : typeof value === 'string'
        ? Number(value)
        : Number.NaN

  return Number.isFinite(candidate) ? candidate : fallback
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(Math.max(value, minimum), maximum)
}

function roundToTenths(value: number): number {
  return Math.round(value * 10) / 10
}

function toSlug(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}
