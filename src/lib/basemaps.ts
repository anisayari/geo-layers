import type { BasemapDefinition, BasemapId } from '../types'

export const BASEMAPS: BasemapDefinition[] = [
  {
    attribution:
      '&copy; Esri, Maxar, Earthstar Geographics, and the GIS User Community',
    description: 'HD realiste',
    id: 'imagery',
    maxZoom: 19,
    name: 'Realiste HD',
    previewUrl:
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/4/5/8',
    tileUrl:
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  },
  {
    attribution:
      '&copy; OpenStreetMap contributors &copy; CARTO',
    description: 'Noir profond',
    id: 'dark',
    maxZoom: 20,
    name: 'Noir',
    previewUrl:
      'https://a.basemaps.cartocdn.com/dark_all/4/8/5.png',
    tileUrl:
      'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png',
  },
  {
    attribution:
      '&copy; OpenStreetMap contributors &copy; CARTO',
    description: 'Streets propre, proche Google',
    id: 'voyager',
    maxZoom: 20,
    name: 'Google-like',
    previewUrl:
      'https://a.basemaps.cartocdn.com/rastertiles/voyager/4/8/5.png',
    tileUrl:
      'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png',
  },
  {
    attribution: '&copy; OpenStreetMap contributors',
    description: 'OSM standard',
    id: 'osm',
    maxZoom: 19,
    name: 'OSM',
    previewUrl: 'https://a.tile.openstreetmap.org/4/8/5.png',
    tileUrl: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
  },
  {
    attribution:
      '&copy; OpenTopoMap contributors &copy; OpenStreetMap contributors',
    description: 'Topographie relief',
    id: 'topo',
    maxZoom: 17,
    name: 'Topo',
    previewUrl: 'https://a.tile.opentopomap.org/4/8/5.png',
    tileUrl: 'https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png',
  },
]

export function getBasemapById(id: BasemapId): BasemapDefinition {
  return BASEMAPS.find((basemap) => basemap.id === id) ?? BASEMAPS[0]
}
