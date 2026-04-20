import { useEffect, useRef } from 'react'
import L from 'leaflet'
import { formatTime } from '../lib/animation'
import type {
  BasemapDefinition,
  CountryDefinition,
  Keyframe,
  OutlineStyle,
  Viewport,
} from '../types'

type MapCanvasProps = {
  basemap: BasemapDefinition
  controlledView: Viewport
  country: CountryDefinition | null
  interactive: boolean
  isPlaying: boolean
  keyframes: Keyframe[]
  onSelectKeyframe: (id: string) => void
  onUpdateKeyframe: (
    id: string,
    updates: Pick<Keyframe, 'lat' | 'lng'>,
  ) => void
  onViewportChange: (view: Viewport) => void
  outlineStyle: OutlineStyle
  selectedKeyframeId: string | null
  showLabels: boolean
  showRoute: boolean
}

const ROUTE_COLOR = '#ff9f43'
const PREVIEW_COLOR = '#8dd86f'

export function MapCanvas({
  basemap,
  controlledView,
  country,
  interactive,
  isPlaying,
  keyframes,
  onSelectKeyframe,
  onUpdateKeyframe,
  onViewportChange,
  outlineStyle,
  selectedKeyframeId,
  showLabels,
  showRoute,
}: MapCanvasProps) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<L.Map | null>(null)
  const baseLayerRef = useRef<L.TileLayer | null>(null)
  const countryLayerRef = useRef<L.GeoJSON | null>(null)
  const overlayLayerRef = useRef<L.LayerGroup | null>(null)
  const routeLayerRef = useRef<L.Polyline | null>(null)
  const previewLayerRef = useRef<L.CircleMarker | null>(null)
  const onViewportChangeRef = useRef(onViewportChange)
  const onSelectKeyframeRef = useRef(onSelectKeyframe)
  const onUpdateKeyframeRef = useRef(onUpdateKeyframe)
  const selectedKeyframeIdRef = useRef(selectedKeyframeId)

  useEffect(() => {
    onViewportChangeRef.current = onViewportChange
  }, [onViewportChange])

  useEffect(() => {
    onSelectKeyframeRef.current = onSelectKeyframe
  }, [onSelectKeyframe])

  useEffect(() => {
    onUpdateKeyframeRef.current = onUpdateKeyframe
  }, [onUpdateKeyframe])

  useEffect(() => {
    selectedKeyframeIdRef.current = selectedKeyframeId
  }, [selectedKeyframeId])

  useEffect(() => {
    if (hostRef.current == null || mapRef.current != null) {
      return
    }

    const map = L.map(hostRef.current, {
      attributionControl: true,
      center: [controlledView.lat, controlledView.lng],
      doubleClickZoom: interactive,
      fadeAnimation: false,
      inertia: false,
      markerZoomAnimation: false,
      preferCanvas: true,
      scrollWheelZoom: interactive,
      zoom: controlledView.zoom,
      zoomControl: true,
      zoomAnimation: false,
    })

    mapRef.current = map
    overlayLayerRef.current = L.layerGroup().addTo(map)
    routeLayerRef.current = L.polyline([], {
      color: ROUTE_COLOR,
      dashArray: '10 8',
      lineCap: 'round',
      lineJoin: 'round',
      opacity: 0.8,
      weight: 3,
    }).addTo(map)
    previewLayerRef.current = L.circleMarker(
      [controlledView.lat, controlledView.lng],
      {
        color: PREVIEW_COLOR,
        fillColor: PREVIEW_COLOR,
        fillOpacity: 0.18,
        radius: 10,
        weight: 3,
      },
    ).addTo(map)

    L.control.scale({ imperial: false }).addTo(map)

    const handleMoveEnd = () => {
      const center = map.getCenter()

      onViewportChangeRef.current({
        lat: Number(center.lat.toFixed(6)),
        lng: Number(center.lng.toFixed(6)),
        zoom: Number(map.getZoom().toFixed(2)),
      })
    }

    const handleClick = (event: L.LeafletMouseEvent) => {
      if (!interactive || selectedKeyframeIdRef.current == null) {
        return
      }

      onUpdateKeyframeRef.current(selectedKeyframeIdRef.current, {
        lat: Number(event.latlng.lat.toFixed(6)),
        lng: Number(event.latlng.lng.toFixed(6)),
      })
    }

    map.on('moveend', handleMoveEnd)
    map.on('click', handleClick)

    window.setTimeout(() => map.invalidateSize(), 0)

    return () => {
      map.off('moveend', handleMoveEnd)
      map.off('click', handleClick)
      map.remove()
      mapRef.current = null
    }
  }, [controlledView.lat, controlledView.lng, controlledView.zoom, interactive])

  useEffect(() => {
    const map = mapRef.current

    if (map == null) {
      return
    }

    baseLayerRef.current?.remove()
    baseLayerRef.current = L.tileLayer(basemap.tileUrl, {
      attribution: basemap.attribution,
      keepBuffer: 8,
      maxZoom: basemap.maxZoom,
      updateInterval: 120,
      updateWhenIdle: false,
      updateWhenZooming: false,
    }).addTo(map)
    baseLayerRef.current.bringToBack()
  }, [basemap])

  useEffect(() => {
    const map = mapRef.current

    if (map == null) {
      return
    }

    map.attributionControl.setPrefix(false)
  }, [])

  useEffect(() => {
    const map = mapRef.current

    if (map == null) {
      return
    }

    toggleInteractivity(map, interactive)
    window.setTimeout(() => map.invalidateSize(), 0)
  }, [interactive])

  useEffect(() => {
    const map = mapRef.current

    if (map == null) {
      return
    }

    window.setTimeout(() => map.invalidateSize(), 0)
  }, [isPlaying])

  useEffect(() => {
    const map = mapRef.current

    if (map == null) {
      return
    }

    const center = map.getCenter()
    const needsUpdate =
      Math.abs(center.lat - controlledView.lat) > 0.00001 ||
      Math.abs(center.lng - controlledView.lng) > 0.00001 ||
      Math.abs(map.getZoom() - controlledView.zoom) > 0.00001

    if (needsUpdate) {
      map.setView([controlledView.lat, controlledView.lng], controlledView.zoom, {
        animate: false,
      })

      if (isPlaying) {
        baseLayerRef.current?.redraw()
      }
    }

    previewLayerRef.current?.setLatLng([controlledView.lat, controlledView.lng])
  }, [controlledView, isPlaying])

  useEffect(() => {
    countryLayerRef.current?.remove()

    if (country == null || mapRef.current == null) {
      countryLayerRef.current = null
      return
    }

    countryLayerRef.current = L.geoJSON(country.feature, {
      style: () => ({
        color: outlineStyle.color,
        dashArray: outlineStyle.dashArray,
        fillColor: outlineStyle.color,
        fillOpacity: outlineStyle.fillOpacity,
        opacity: outlineStyle.opacity,
        weight: outlineStyle.weight,
      }),
    }).addTo(mapRef.current)

    countryLayerRef.current.bringToBack()
  }, [
    country,
    outlineStyle.color,
    outlineStyle.dashArray,
    outlineStyle.fillOpacity,
    outlineStyle.opacity,
    outlineStyle.weight,
  ])

  useEffect(() => {
    countryLayerRef.current?.setStyle({
      color: outlineStyle.color,
      dashArray: outlineStyle.dashArray,
      fillColor: outlineStyle.color,
      fillOpacity: outlineStyle.fillOpacity,
      opacity: outlineStyle.opacity,
      weight: outlineStyle.weight,
    })
  }, [outlineStyle])

  useEffect(() => {
    const overlayLayer = overlayLayerRef.current
    const routeLayer = routeLayerRef.current

    if (overlayLayer == null || routeLayer == null) {
      return
    }

    overlayLayer.clearLayers()

    const points = keyframes.map((keyframe, index) => {
      const isActive = keyframe.id === selectedKeyframeId
      const marker = L.marker([keyframe.lat, keyframe.lng], {
        draggable: interactive,
        icon: createKeyframeIcon(index, isActive),
        keyboard: false,
        zIndexOffset: isActive ? 1000 : 0,
      })

      marker.on('click', () => {
        onSelectKeyframeRef.current(keyframe.id)
      })

      marker.on('dragstart', () => {
        onSelectKeyframeRef.current(keyframe.id)
      })

      marker.on('dragend', () => {
        const next = marker.getLatLng()

        onUpdateKeyframeRef.current(keyframe.id, {
          lat: Number(next.lat.toFixed(6)),
          lng: Number(next.lng.toFixed(6)),
        })
      })

      if (showLabels) {
        marker.bindTooltip(
          `${String(index + 1).padStart(2, '0')} ${keyframe.title} - ${formatTime(
            keyframe.time,
          )}`,
          {
            direction: 'top',
            offset: [0, -12],
            opacity: 0.95,
          },
        )
      }

      marker.addTo(overlayLayer)

      return [keyframe.lat, keyframe.lng] as L.LatLngTuple
    })

    routeLayer.setLatLngs(showRoute ? points : [])
    routeLayer.setStyle({
      opacity: showRoute && points.length > 1 ? 0.85 : 0,
    })
    routeLayer.bringToFront()
  }, [interactive, keyframes, selectedKeyframeId, showLabels, showRoute])

  return <div className="map-canvas" ref={hostRef} />
}

function createKeyframeIcon(index: number, isActive: boolean): L.DivIcon {
  return L.divIcon({
    className: 'map-keyframe-host',
    html: `<span class="map-keyframe-icon${
      isActive ? ' is-active' : ''
    }"><span>${String(index + 1).padStart(2, '0')}</span></span>`,
    iconAnchor: [13, 13],
    iconSize: [26, 26],
  })
}

function toggleInteractivity(map: L.Map, interactive: boolean) {
  const method = interactive ? 'enable' : 'disable'

  map.dragging[method]()
  map.touchZoom[method]()
  map.doubleClickZoom[method]()
  map.scrollWheelZoom[method]()
  map.boxZoom[method]()
  map.keyboard[method]()
}
