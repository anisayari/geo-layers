import { compileAnimationPreset, getAnimationPresetById } from './animationPresets'
import { getCountryByName } from './countries'
import type { BasemapId, Project } from '../types'

export function createDefaultProject(
  countryName = 'France',
  presetId = 'country-reveal',
  basemapId: BasemapId = 'voyager',
): Project {
  const country = getCountryByName(countryName)
  const preset = getAnimationPresetById(presetId)
  const compiled = compileAnimationPreset(country, preset, preset.outlineColor)

  return {
    animationPresetId: preset.id,
    basemapId,
    countryName: country.name,
    description: `Preset ${preset.name} applique a ${country.name}.`,
    easing: 'easeInOut',
    keyframes: compiled.keyframes,
    outlineColor: preset.outlineColor,
    showLabels: true,
    showOutline: true,
    showRoute: true,
    title: 'Geo Layers Editor',
  }
}
