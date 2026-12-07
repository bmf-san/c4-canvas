import { t } from '../i18n';
import { createNode, presetById, type NodePreset, type PresetId } from '../model/defaults';

export function defaultName(preset: NodePreset): string {
  switch (preset.type) {
    case 'person':
      return t('default.person');
    case 'system':
      return t('default.system');
    case 'container':
      if (preset.shape === 'database') return t('default.database');
      if (preset.shape === 'queue') return t('default.queue');
      return t('default.container');
    case 'component':
      return t('default.component');
    case 'boundary':
      return t(`default.boundary.${preset.boundaryKind}`);
    case 'deploymentNode':
      return t('default.deploymentNode');
  }
}

export function nodeFromPreset(presetId: PresetId, cx: number, cy: number) {
  const preset = presetById(presetId)!;
  return createNode(preset, cx, cy, defaultName(preset));
}
