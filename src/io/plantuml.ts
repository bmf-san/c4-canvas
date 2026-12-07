import type { Diagram } from '../model/types';
import { buildAliases } from './aliases';
import { layoutTree } from './layoutOrder';
import { orderedRelationships, relationshipStatement, treeStatements, type MacroDialect } from './mermaid';

export const plantUmlDialect: MacroDialect = {
  // PlantUML strings cannot contain double quotes; "\n" inside a string is a line break.
  quote: (text) => `"${text.replace(/\\/g, '\\\\').replace(/"/g, "'").replace(/\r?\n/g, '\\n')}"`,
  indent: '  ',
  comment: "'",
  omitEmptyGroups: false,
};

/** The C4-PlantUML files that define every macro the diagram uses. Each file includes the levels below it. */
export function plantUmlIncludes(d: Diagram): string[] {
  const has = (predicate: (n: Diagram['nodes'][number]) => boolean): boolean => d.nodes.some(predicate);
  const needsDeployment = d.level === 'deployment' || has((n) => n.type === 'deploymentNode');
  const needsComponent = has((n) => n.type === 'component');
  const needsContainer = has((n) => n.type === 'container' || (n.type === 'boundary' && n.boundaryKind === 'container'));
  const files: string[] = [];
  if (d.level === 'dynamic') files.push('C4_Dynamic');
  else if (needsComponent || d.level === 'component') files.push('C4_Component');
  else if (needsContainer || d.level === 'container') files.push('C4_Container');
  else if (!needsDeployment) files.push('C4_Context');
  if (needsDeployment) files.push('C4_Deployment');
  // PlantUML includes a file only once, so overlapping includes are harmless.
  return files.map((f) => `!include <C4/${f}>`);
}

export function toPlantUml(d: Diagram): string {
  const aliases = buildAliases(d);
  const lines = ['@startuml', ...plantUmlIncludes(d), ''];
  const title = d.title.replace(/\s+/g, ' ').trim();
  if (title) lines.push(`title ${title}`, '');
  lines.push(...treeStatements(layoutTree(d), aliases, plantUmlDialect, 0));
  const relationships = orderedRelationships(d);
  if (relationships.length > 0) lines.push('');
  for (const r of relationships) lines.push(relationshipStatement(r, aliases, plantUmlDialect));
  lines.push('', 'SHOW_LEGEND()', '@enduml');
  return `${lines.join('\n')}\n`;
}
