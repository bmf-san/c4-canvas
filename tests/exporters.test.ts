import { describe, expect, it } from 'vitest';
import { buildAliases } from '../src/io/aliases';
import { extractModelFromSvg, extractModelFromText } from '../src/io/files';
import { extractModelFromMarkdown, toMarkdown } from '../src/io/markdown';
import { toMermaid } from '../src/io/mermaid';
import { plantUmlIncludes, toPlantUml } from '../src/io/plantuml';
import { toStructurizr } from '../src/io/structurizr';
import { withComputedParents } from '../src/model/geometry';
import { sampleDiagram } from '../src/model/sample';
import { parseDiagram } from '../src/model/validate';
import { renderDiagramSvg } from '../src/render/diagramSvg';
import { diagram, node, rel } from './helpers';

describe('buildAliases', () => {
  it('uses valid user aliases and makes the rest from names, unique and not reserved', () => {
    const aliases = buildAliases(
      diagram([
        node('1', 'container', [0, 0, 100, 60], { name: 'Web Application' }),
        node('2', 'container', [0, 0, 100, 60], { name: 'Web application' }),
        node('3', 'person', [0, 0, 100, 60], { name: '顧客' }),
        node('4', 'container', [0, 0, 100, 60], { name: 'Database' }),
        node('5', 'system', [0, 0, 100, 60], { name: 'x', alias: 'core' }),
        node('6', 'system', [0, 0, 100, 60], { name: 'y', alias: 'core' }),
        node('7', 'container', [0, 0, 100, 60], { name: '受付 API' }),
        node('8', 'container', [0, 0, 100, 60], { name: 'HTTPServer gateway' }),
      ]),
    );
    expect(['1', '2', '3', '4', '5', '6', '7', '8'].map((id) => aliases.get(id))).toEqual([
      'webApplication',
      'webApplication1',
      'person1',
      'database1',
      'core',
      'y',
      'api',
      'httpServerGateway',
    ]);
  });
});

describe('Mermaid', () => {
  it('nests boundaries, follows the reading order and keeps text safe', () => {
    const d = withComputedParents(
      diagram(
        [
          node('b', 'boundary', [0, 200, 800, 400], { name: 'Shop', alias: 'shop' }),
          node('db', 'container', [400, 300, 200, 120], { name: 'DB', alias: 'db', shape: 'database', technology: 'PostgreSQL' }),
          node('api', 'container', [50, 300, 200, 120], { name: 'API', alias: 'api', description: 'Says "hi"\nand more' }),
          node('user', 'person', [0, 0, 200, 150], { name: 'User', alias: 'user', external: true }),
        ],
        [rel('r1', 'user', 'api', { technology: 'HTTPS' }), rel('r2', 'api', 'db', { bidirectional: true })],
      ),
    );
    expect(toMermaid(d)).toBe(
      [
        'C4Container',
        '  title Test',
        '  Person_Ext(user, "User")',
        '  System_Boundary(shop, "Shop") {',
        '    Container(api, "API", "", "Says \'hi\'<br/>and more")',
        '    ContainerDb(db, "DB", "PostgreSQL")',
        '  }',
        '',
        '  Rel(user, api, "Uses", "HTTPS")',
        '  BiRel(api, db, "Uses")',
        '',
        '  UpdateLayoutConfig($c4ShapeInRow="2", $c4BoundaryInRow="1")',
        '',
      ].join('\n'),
    );
  });

  it('numbers dynamic diagrams by the order of the relationships', () => {
    const d = diagram([node('a', 'system', [0, 0, 100, 60]), node('b', 'system', [200, 0, 100, 60])], [
      rel('second', 'b', 'a', { description: 'Replies', order: 2 }),
      rel('first', 'a', 'b', { description: 'Asks', order: 1 }),
    ], { level: 'dynamic' });
    const lines = toMermaid(d).split('\n');
    expect(lines[0]).toBe('C4Dynamic');
    expect(lines.indexOf('  Rel(a, b, "Asks")')).toBeLessThan(lines.indexOf('  Rel(b, a, "Replies")'));
  });

  it('merges relationships in the same direction between two elements, which Mermaid would overwrite', () => {
    const d = diagram([node('a', 'person', [0, 0, 100, 60]), node('b', 'system', [200, 0, 100, 60])], [
      rel('r1', 'a', 'b', { description: 'Asks', technology: 'HTTPS' }),
      rel('r2', 'b', 'a', { description: 'Replies' }),
      rel('r3', 'a', 'b', { description: 'Pays', technology: 'HTTPS', bidirectional: true }),
      rel('r4', 'a', 'b', { description: 'Signs in', technology: 'SAML' }),
    ]);
    const lines = toMermaid(d).split('\n');
    const merged = lines.indexOf('  Rel(a, b, "Asks / Pays / Signs in", "HTTPS, SAML")');
    expect(merged).toBeGreaterThan(0);
    expect(lines[merged - 1]).toBe('  %% Merged 3 relationships: Mermaid draws only one per direction between two elements');
    expect(lines).toContain('  Rel(b, a, "Replies")');
    expect(lines.filter((l) => /^ {2}(Bi)?Rel\(a, b,/.test(l))).toHaveLength(1);

    const both = diagram(d.nodes, [rel('r1', 'a', 'b', { description: 'Syncs', bidirectional: true }), rel('r2', 'a', 'b', { description: 'Backs up', bidirectional: true })]);
    expect(toMermaid(both)).toContain('  BiRel(a, b, "Syncs / Backs up")');
  });

  it('writes the step numbers into the labels when a dynamic diagram repeats a pair, because C4Dynamic would renumber them', () => {
    const nodes = [node('a', 'person', [0, 0, 100, 60]), node('b', 'container', [200, 0, 100, 60]), node('c', 'container', [400, 0, 100, 60])];
    const d = diagram(nodes, [
      rel('d3', 'a', 'b', { description: 'Merges it', order: 3 }),
      rel('d1', 'a', 'b', { description: 'Opens a pull request', order: 1 }),
      rel('d2', 'b', 'c', { description: 'Starts checks', order: 2 }),
    ], { level: 'dynamic' });
    const lines = toMermaid(d).split('\n');
    expect(lines[0]).toBe('C4Container');
    expect(lines[2]).toMatch(/^ {2}%% Not C4Dynamic: /);
    expect(lines).toContain('  Rel(a, b, "1: Opens a pull request / 3: Merges it")');
    expect(lines).toContain('  Rel(b, c, "2: Starts checks")');

    const withComponent = diagram([...nodes, node('k', 'component', [600, 0, 100, 60])], d.relationships, { level: 'dynamic' });
    expect(toMermaid(withComponent).split('\n')[0]).toBe('C4Component');
  });

  it('leaves out groups with nothing inside, which Mermaid cannot parse, and keeps the title parsable', () => {
    const d = withComputedParents(
      diagram(
        [
          node('lb', 'deploymentNode', [0, 0, 300, 200], { name: 'Load Balancer', alias: 'lb' }),
          node('outer', 'boundary', [400, 0, 600, 400], { name: 'Outer', alias: 'outer' }),
          node('inner', 'boundary', [420, 20, 300, 200], { name: 'Inner', alias: 'inner' }),
          node('web', 'container', [0, 500, 200, 100], { name: 'Web', alias: 'web' }),
        ],
        [rel('r1', 'lb', 'web', { description: 'Forwards to' })],
        { title: 'C# platform; live' },
      ),
    );
    const out = toMermaid(d);
    expect(out).toContain('  title C＃ platform； live\n');
    expect(out).not.toMatch(/Deployment_Node\(|Boundary\(/);
    expect(out).toContain('UpdateLayoutConfig($c4ShapeInRow="1", $c4BoundaryInRow="1")');
    expect(out).toContain('  %% Left out: Load Balancer has nothing inside, which Mermaid cannot draw');
    expect(out).toContain('  %% Left out: Outer has nothing inside, which Mermaid cannot draw');
    expect(out).toContain('  %% Left out: Rel(lb, web, "Forwards to")');
  });
});

describe('C4-PlantUML', () => {
  it('includes the files that define every macro in use', () => {
    expect(plantUmlIncludes(diagram([node('a', 'system', [0, 0, 1, 1])], [], { level: 'context' }))).toEqual(['!include <C4/C4_Context>']);
    expect(plantUmlIncludes(diagram([node('a', 'component', [0, 0, 1, 1]), node('n', 'deploymentNode', [0, 0, 9, 9])], [], { level: 'context' }))).toEqual([
      '!include <C4/C4_Component>',
      '!include <C4/C4_Deployment>',
    ]);
  });

  it('writes line breaks as \\n and wraps the diagram in @startuml', () => {
    const out = toPlantUml(diagram([node('a', 'system', [0, 0, 100, 60], { alias: 'a', description: 'one\ntwo' })]));
    expect(out).toContain('System(a, "a", "one\\ntwo")');
    expect(out.startsWith('@startuml\n')).toBe(true);
    expect(out.trimEnd().endsWith('@enduml')).toBe(true);
  });
});

describe('Structurizr DSL', () => {
  it('turns a system boundary into the software system that owns its containers', () => {
    const out = toStructurizr(sampleDiagram('en'), 'en');
    expect(out).toContain('internetBanking = softwareSystem "Internet Banking System" {');
    expect(out).toMatch(/db = container "Database" ".*" "Oracle Database Schema" "Database"/);
    expect(out).toContain('emailSystem = softwareSystem "E-mail System" "The internal Microsoft Exchange e-mail system." "External"');
    expect(out).toContain('container internetBanking "Containers" {');
    expect(out).toContain('apiApp -> db "Reads from and writes to" "SQL/TCP"');
  });

  it('puts the same container drawn in two deployment nodes into one container with two instances', () => {
    const d = withComputedParents(
      diagram(
        [
          node('n1', 'deploymentNode', [0, 0, 400, 300], { name: 'Primary', alias: 'primary', technology: 'Ubuntu' }),
          node('n2', 'deploymentNode', [500, 0, 400, 300], { name: 'Secondary', alias: 'secondary' }),
          node('db1', 'container', [50, 50, 200, 120], { name: 'Database', alias: 'db1' }),
          node('db2', 'container', [550, 50, 200, 120], { name: 'Database', alias: 'db2' }),
          node('g', 'boundary', [0, 600, 400, 300], { name: 'Group', boundaryKind: 'generic' }),
        ],
        [rel('r1', 'db1', 'db2', { description: 'Replicates to' }), rel('r2', 'n1', 'n2', { description: 'Connects' }), rel('r3', 'db1', 'g')],
        { level: 'deployment', title: 'Live' },
      ),
    );
    const out = toStructurizr(d, 'en');
    expect(out).toContain('generatedSystem = softwareSystem "Live" {');
    expect(out).toContain('db1 = container "Database"');
    expect(out).not.toContain('db2 = container');
    expect(out.match(/containerInstance db1/g)).toHaveLength(2);
    expect(out).not.toContain('db1 -> db1');
    expect(out).toContain('primary -> secondary "Connects"');
    expect(out).toContain('// Not supported by Structurizr: Database -> Group');
    expect(out).toContain('deployment * "Default" "Deployment" {');
  });

  it('escapes quotes in strings', () => {
    const out = toStructurizr(diagram([node('a', 'person', [0, 0, 100, 60], { name: 'The "admin"', alias: 'admin' })], [], { level: 'context' }), 'en');
    expect(out).toContain('admin = person "The \\"admin\\""');
  });

  it('keeps backslashes, which Structurizr does not unescape, away from the closing quote', () => {
    const out = toStructurizr(diagram([node('a', 'container', [0, 0, 100, 60], { name: 'Share', alias: 'share', description: 'Mounts D:\\data\\', technology: 'SMB' })]), 'en');
    expect(out).toContain('share = container "Share" "Mounts D:\\data\\ " "SMB"');
  });

  it('declares a group separator when groups are nested', () => {
    const d = withComputedParents(
      diagram(
        [
          node('ent', 'boundary', [0, 0, 1000, 800], { name: 'Big Bank', boundaryKind: 'enterprise' }),
          node('retail', 'boundary', [40, 40, 600, 400], { name: 'Retail/Online', boundaryKind: 'generic' }),
          node('ib', 'system', [80, 80, 200, 120], { name: 'Internet Banking', alias: 'ib' }),
        ],
        [],
        { level: 'context' },
      ),
    );
    const out = toStructurizr(d, 'en');
    expect(out).toContain('"structurizr.groupSeparator" "/"');
    expect(out).toContain('group "Big Bank" {');
    expect(out).toContain('group "Retail∕Online" {');
  });

  it('gives deployment nodes that end up side by side different names', () => {
    const d = withComputedParents(
      diagram(
        [
          node('g1', 'boundary', [0, 0, 500, 400], { name: 'Zone A', boundaryKind: 'generic' }),
          node('g2', 'boundary', [600, 0, 500, 400], { name: 'Zone B', boundaryKind: 'generic' }),
          node('w1', 'deploymentNode', [40, 40, 300, 200], { name: 'Web Server', alias: 'w1' }),
          node('w2', 'deploymentNode', [640, 40, 300, 200], { name: 'Web Server', alias: 'w2' }),
        ],
        [],
        { level: 'deployment' },
      ),
    );
    const out = toStructurizr(d, 'en');
    expect(out).toContain('w1 = deploymentNode "Web Server"');
    expect(out).toContain('w2 = deploymentNode "Web Server (2)"');
  });
});

describe('Markdown', () => {
  it('renders as Mermaid on GitHub and can be opened again', () => {
    const d = { ...sampleDiagram('ja'), title: 'a -- b --> c' };
    const md = toMarkdown(d, 'ja');
    expect(md).toContain('```mermaid\nC4Container\n');
    expect(md).toContain('| 名前 | 種類 | 技術 | 説明 | 含まれる場所 |');
    // The comment that carries the data must not be closed early by the text inside it.
    const comment = md.slice(md.indexOf('<!-- c4-canvas:model'));
    expect(comment.indexOf('-->')).toBe(comment.length - '-->\n'.length);
    expect(parseDiagram(extractModelFromMarkdown(md))).toEqual(d);
  });
});

describe('SVG export', () => {
  it('embeds the diagram so that the image can be opened again', () => {
    const d = sampleDiagram('en');
    const { svg, width, height } = renderDiagramSvg(d, {
      background: 'white',
      includeTitle: true,
      includeLegend: true,
      embeddedModel: JSON.stringify(d),
      lang: 'en',
    });
    expect(width).toBeGreaterThan(1000);
    expect(height).toBeGreaterThan(900);
    expect(svg).toContain('Internet Banking System - Containers');
    expect(parseDiagram(extractModelFromSvg(svg))).toEqual(d);
    expect(parseDiagram(extractModelFromText(svg))).toEqual(d);
  });

  it('exports only the selected nodes and what is nested in them', () => {
    const d = sampleDiagram('en');
    const { svg, width, height } = renderDiagramSvg(d, { background: 'transparent', includeTitle: false, includeLegend: false, nodeIds: ['n_boundary'], lang: 'en' });
    expect(svg).toContain('API Application');
    expect(svg).not.toContain('Personal Banking Customer');
    expect(svg).not.toContain(`width="${width}" height="${height}" fill="#FFFFFF"`);
  });
});
