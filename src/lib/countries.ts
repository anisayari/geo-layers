import atlas from 'world-atlas/countries-110m.json'
import { feature } from 'topojson-client'
import type {
  CountryAnchor,
  CountryDefinition,
  CountryFeature,
  Viewport,
} from '../types'

type Ratio = {
  x: number
  y: number
}

const GEO = feature(
  atlas as never,
  (atlas as { objects: { countries: unknown } }).objects.countries as never,
) as unknown as {
  features: CountryFeature[]
}

const ANCHOR_RATIOS: Record<CountryAnchor, Ratio> = {
  country: { x: 0.5, y: 0.5 },
  east: { x: 0.72, y: 0.5 },
  north: { x: 0.5, y: 0.28 },
  'north-east': { x: 0.68, y: 0.3 },
  'north-west': { x: 0.32, y: 0.3 },
  south: { x: 0.5, y: 0.72 },
  'south-east': { x: 0.68, y: 0.7 },
  'south-west': { x: 0.32, y: 0.7 },
  west: { x: 0.28, y: 0.5 },
}

export const COUNTRIES: CountryDefinition[] = GEO.features.filter(
  (entry) => entry.properties.name !== 'Antarctica',
)
  .map((entry) => {
    const bbox = getBBox(entry.geometry.coordinates)

    return {
      bbox,
      center: {
        lat: roundCoordinate((bbox[1] + bbox[3]) / 2),
        lng: roundCoordinate((bbox[0] + bbox[2]) / 2),
      },
      feature: entry,
      fitZoom: getZoomForBounds(bbox),
      id: slugify(entry.properties.name),
      name: entry.properties.name,
    }
  })
  .sort((left, right) => left.name.localeCompare(right.name))

export function getCountryByName(name: string | null | undefined) {
  return COUNTRIES.find((country) => country.name === name) ?? COUNTRIES[0]
}

export function getCountryAnchorView(
  country: CountryDefinition,
  anchor: CountryAnchor,
  zoomOffset: number,
): Viewport {
  const ratio = ANCHOR_RATIOS[anchor]
  const [west, south, east, north] = country.bbox
  const lat = north - (north - south) * ratio.y
  const lng = west + (east - west) * ratio.x

  return {
    lat: roundCoordinate(lat),
    lng: roundCoordinate(lng),
    zoom: roundZoom(clamp(country.fitZoom + zoomOffset, 2.2, 12.5)),
  }
}

function getBBox(coordinates: unknown): [number, number, number, number] {
  const points: [number, number][] = []

  collectPoints(coordinates, points)

  let west = Infinity
  let south = Infinity
  let east = -Infinity
  let north = -Infinity

  for (const [lng, lat] of points) {
    west = Math.min(west, lng)
    south = Math.min(south, lat)
    east = Math.max(east, lng)
    north = Math.max(north, lat)
  }

  return [west, south, east, north]
}

function collectPoints(
  coordinates: unknown,
  points: [number, number][],
): void {
  if (!Array.isArray(coordinates) || coordinates.length === 0) {
    return
  }

  if (
    typeof coordinates[0] === 'number' &&
    typeof coordinates[1] === 'number'
  ) {
    points.push([coordinates[0], coordinates[1]])
    return
  }

  for (const entry of coordinates) {
    collectPoints(entry, points)
  }
}

function getZoomForBounds(
  bbox: [number, number, number, number],
  width = 1040,
  height = 720,
): number {
  const [west, south, east, north] = bbox
  const lngDiff = Math.max(east - west, 0.0001)
  const latFraction = Math.max(
    (latRad(north) - latRad(south)) / Math.PI,
    0.0001,
  )
  const lngFraction = Math.max(lngDiff / 360, 0.0001)
  const latZoom = Math.log(height / 256 / latFraction) / Math.LN2
  const lngZoom = Math.log(width / 256 / lngFraction) / Math.LN2

  return clamp(Math.min(latZoom, lngZoom) - 0.8, 2.6, 9.8)
}

function latRad(lat: number): number {
  const sin = Math.sin((lat * Math.PI) / 180)
  const value = Math.log((1 + sin) / (1 - sin)) / 2

  return Math.max(Math.min(value, Math.PI), -Math.PI) / 2
}

function roundCoordinate(value: number): number {
  return Math.round(value * 10000) / 10000
}

function roundZoom(value: number): number {
  return Math.round(value * 10) / 10
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(Math.max(value, minimum), maximum)
}

function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}
