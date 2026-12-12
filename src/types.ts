import type { Feature, MultiPolygon, Polygon } from 'geojson'

export type EasingMode = 'linear' | 'easeInOut'

export type TransitionMode =
  | 'linear'
  | 'easeInOut'
  | 'easeIn'
  | 'easeOut'

export type ViewMode = 'edit' | 'preview'

export type BasemapId =
  | 'imagery'
  | 'dark'
  | 'voyager'
  | 'osm'
  | 'topo'

export type CountryAnchor =
  | 'country'
  | 'north'
  | 'south'
  | 'east'
  | 'west'
  | 'north-east'
  | 'north-west'
  | 'south-east'
  | 'south-west'

export type Viewport = {
  lat: number
  lng: number
  zoom: number
}

export type Keyframe = {
  bearing: number
  id: string
  lat: number
  lng: number
  note: string
  pause: number
  perspective: number
  time: number
  tilt: number
  title: string
  transition: TransitionMode
  zoom: number
}

export type CameraState = Viewport & {
  bearing: number
  perspective: number
  tilt: number
}

export type FocusCountryComponent = {
  anchor: CountryAnchor
  hold: number
  id: string
  kind: 'focus-country'
  label: string
  transition: number
  zoomOffset: number
}

export type OrbitCountryComponent = {
  fromAnchor: CountryAnchor
  hold: number
  id: string
  kind: 'orbit-country'
  label: string
  toAnchor: CountryAnchor
  transition: number
  zoomOffset: number
}

export type HoldComponent = {
  duration: number
  id: string
  kind: 'hold'
  label: string
}

export type OutlineCountryComponent = {
  color?: string
  duration: number
  id: string
  kind: 'outline-country'
  label: string
  pulse: boolean
  weight: number
}

export type AnimationComponent =
  | FocusCountryComponent
  | OrbitCountryComponent
  | HoldComponent
  | OutlineCountryComponent

export type AnimationPreset = {
  description: string
  id: string
  name: string
  outlineColor: string
  recommendedBasemapId?: BasemapId
  components: AnimationComponent[]
}

export type AnimationTrack = {
  endTime: number
  id: string
  kind: AnimationComponent['kind']
  label: string
  startTime: number
  summary: string
}

export type OutlineTrack = {
  color: string
  endTime: number
  id: string
  pulse: boolean
  startTime: number
  weight: number
}

export type OutlineStyle = {
  color: string
  dashArray?: string
  fillOpacity: number
  opacity: number
  weight: number
}

export type CompiledAnimation = {
  keyframes: Keyframe[]
  outlineTracks: OutlineTrack[]
  tracks: AnimationTrack[]
}

export type CountryFeature = Feature<
  Polygon | MultiPolygon,
  {
    name: string
  }
>

export type CountryDefinition = {
  bbox: [number, number, number, number]
  center: {
    lat: number
    lng: number
  }
  feature: CountryFeature
  fitZoom: number
  id: string
  name: string
}

export type BasemapDefinition = {
  attribution: string
  description: string
  id: BasemapId
  maxZoom: number
  name: string
  previewUrl: string
  tileUrl: string
}

export type TimelineClip = {
  color: string
  editableKeyframeId?: string
  endTime: number
  id: string
  label: string
  resize?: { keyframeId: string; pause: number }
  selectableKeyframeId?: string
  startTime: number
}

export type TimelineMarker = {
  color: string
  draggableKeyframeId?: string
  id: string
  selectableKeyframeId?: string
  time: number
}

export type TimelineRow = {
  clips: TimelineClip[]
  color: string
  id: string
  kind: 'camera' | 'effect' | 'overlay' | 'preset'
  label: string
  markers: TimelineMarker[]
}

export type Project = {
  animationPresetId: string
  basemapId: BasemapId
  countryName: string
  description: string
  easing: EasingMode
  keyframes: Keyframe[]
  outlineColor: string
  showLabels: boolean
  showOutline: boolean
  showRoute: boolean
  title: string
}
