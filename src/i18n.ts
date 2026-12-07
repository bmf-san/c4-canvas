const ja = {
  'app.name': 'C4 Canvas',
  'app.tagline': 'C4 モデルの図を描いて、PNG・SVG・Markdown などで書き出す',

  'action.new': '新規',
  'action.open': '開く',
  'action.save': '保存',
  'action.export': '書き出し',
  'action.share': 'リンクで共有',
  'action.undo': '元に戻す',
  'action.redo': 'やり直す',
  'action.help': '使い方',
  'action.sample': 'サンプルを開く',
  'action.delete': '削除',
  'action.duplicate': '複製',
  'action.zoomIn': 'ズームイン',
  'action.zoomOut': 'ズームアウト',
  'action.zoomFit': '全体を表示',
  'action.zoomReset': '100% にする',
  'action.language': 'English',
  'action.languageLabel': 'Switch to English',

  'tool.select': '選択',
  'tool.hand': '手のひら（画面を動かす）',

  'title.placeholder': '図のタイトル',

  'level.context': 'システムコンテキスト図',
  'level.container': 'コンテナ図',
  'level.component': 'コンポーネント図',
  'level.dynamic': 'ダイナミック図',
  'level.deployment': 'デプロイメント図',

  'palette.title': '要素',
  'palette.section.systems': '人とシステム',
  'palette.section.containers': 'コンテナとコンポーネント',
  'palette.section.groups': '境界とデプロイ',
  'palette.hint': 'クリックで追加、ドラッグで好きな場所に置く。要素の端の点をドラッグすると関係を引ける。',

  'preset.person': '人',
  'preset.person-ext': '外部の人',
  'preset.system': 'ソフトウェアシステム',
  'preset.system-ext': '外部システム',
  'preset.container': 'コンテナ',
  'preset.container-db': 'データベース',
  'preset.container-queue': 'キュー',
  'preset.container-ext': '外部コンテナ',
  'preset.component': 'コンポーネント',
  'preset.boundary-system': 'システム境界',
  'preset.boundary-container': 'コンテナ境界',
  'preset.boundary-enterprise': 'エンタープライズ境界',
  'preset.deployment-node': 'デプロイメントノード',

  'default.person': '利用者',
  'default.system': 'ソフトウェアシステム',
  'default.container': 'コンテナ',
  'default.database': 'データベース',
  'default.queue': 'キュー',
  'default.component': 'コンポーネント',
  'default.boundary.system': 'システム',
  'default.boundary.container': 'コンテナ',
  'default.boundary.enterprise': '組織',
  'default.boundary.generic': 'グループ',
  'default.deploymentNode': 'ノード',
  'default.relationship': '利用する',
  'default.title': '無題の図',

  'type.person': '人',
  'type.system': 'ソフトウェアシステム',
  'type.container': 'コンテナ',
  'type.component': 'コンポーネント',
  'type.boundary': '境界',
  'type.deploymentNode': 'デプロイメントノード',
  'boundary.enterprise': 'エンタープライズ',
  'boundary.system': 'ソフトウェアシステム',
  'boundary.container': 'コンテナ',
  'boundary.generic': 'そのほか',
  'shape.box': '箱',
  'shape.database': 'データベース',
  'shape.queue': 'キュー',

  'inspector.diagram': '図',
  'inspector.title': 'タイトル',
  'inspector.level': '図の種類',
  'inspector.stats': '要素 {nodes} 個、関係 {relationships} 本',
  'inspector.name': '名前',
  'inspector.type': '種類',
  'inspector.kind': '境界の種類',
  'inspector.technology': '技術',
  'inspector.typeLabel': '種類として表示する文字',
  'inspector.description': '説明',
  'inspector.external': '外部（対象の範囲の外）',
  'inspector.shape': '形',
  'inspector.alias': 'コードでの ID',
  'inspector.aliasPlaceholder': '空なら名前から作る',
  'inspector.aliasHint': 'Mermaid・PlantUML・Structurizr に書き出すときの ID',
  'inspector.aliasInvalid': '英字か _ で始まる、英数字と _ だけを使えます',
  'inspector.aliasReserved': '予約語なので使えません',
  'inspector.aliasDuplicate': 'ほかの要素と同じ ID です',
  'inspector.geometry': '位置とサイズ',
  'inspector.relationship': '関係',
  'inspector.from': 'から',
  'inspector.to': 'へ',
  'inspector.swap': '向きを入れ替える',
  'inspector.bidirectional': '双方向',
  'inspector.order': '順番',
  'inspector.orderHint': 'ダイナミック図で付く番号の順',
  'inspector.selected': '{count} 個を選択中',
  'inspector.align': '整列',
  'inspector.distribute': '等間隔に並べる',
  'inspector.tipsTitle': 'ヒント',
  'inspector.tips':
    'ダブルクリックで名前を直接編集できます。要素を境界の中に置くと、その境界に含まれます。Shift を押しながらクリックすると複数を選べます。',

  'align.left': '左揃え',
  'align.hcenter': '左右の中央揃え',
  'align.right': '右揃え',
  'align.top': '上揃え',
  'align.vcenter': '上下の中央揃え',
  'align.bottom': '下揃え',
  'distribute.horizontal': '横に等間隔',
  'distribute.vertical': '縦に等間隔',

  'empty.title': 'C4 モデルの図を描きましょう',
  'empty.body':
    '左の一覧から要素を選んで置き、要素の端の点をドラッグして関係を引きます。できた図は PNG・SVG・Markdown などで書き出せます。',
  'empty.sample': 'サンプルを開く',
  'empty.privacy': '図のデータは、このブラウザの中だけで扱います。どこにも送りません。',

  'export.title': '書き出し',
  'export.format.png': 'PNG',
  'export.format.svg': 'SVG',
  'export.format.markdown': 'Markdown',
  'export.format.plantuml': 'C4-PlantUML',
  'export.format.structurizr': 'Structurizr DSL',
  'export.format.json': 'JSON',
  'export.about.png': '資料やスライドに貼る画像。',
  'export.about.svg': '拡大しても粗くならない画像。',
  'export.about.markdown':
    'Mermaid の C4 図と、要素・関係の表。GitHub ではそのまま図として表示されます。配置は Mermaid が決めるので、キャンバスと同じにはなりません。中が空の境界とノードは Mermaid で描けないので省きます。',
  'export.about.plantuml': 'C4-PlantUML のコード。配置は PlantUML が決めます。',
  'export.about.structurizr':
    'Structurizr DSL のワークスペース。システム境界の外にあるコンテナは、図のタイトルの名前のシステムにまとめます。',
  'export.about.json': '編集を続けるためのファイル。「開く」で読み込めます。',
  'export.scale': '倍率',
  'export.background': '背景',
  'export.background.white': '白',
  'export.background.transparent': '透明',
  'export.includeTitle': 'タイトルを入れる',
  'export.includeLegend': '凡例を入れる',
  'export.selectionOnly': '選んでいる要素だけ',
  'export.embed': '編集用のデータを埋め込む（あとで「開く」で編集を続けられる）',
  'export.download': 'ダウンロード',
  'export.copy': 'コピー',
  'export.copyImage': '画像をコピー',
  'export.close': '閉じる',
  'export.empty': '図に要素がありません。',

  'toast.saved': '{name} を保存しました',
  'toast.copied': 'コピーしました',
  'toast.copyFailed': 'コピーできませんでした',
  'toast.opened': '{name} を開きました（⌘Z で戻せます）',
  'toast.openFailed': '開けませんでした：{reason}',
  'toast.linkCopied': '共有リンクをコピーしました。リンクに図のデータが入っています',
  'toast.linkLong': 'リンクが長いため、貼り付け先によっては途中で切れます。JSON の保存も使ってください',
  'toast.newDiagram': '新しい図にしました（⌘Z で戻せます）',
  'toast.sharedLoaded': '共有リンクの図を開きました（⌘Z で前の図に戻せます）',
  'toast.sampleLoaded': 'サンプルを開きました（⌘Z で戻せます）',
  'toast.exported': '{name} を書き出しました',
  'toast.pasteFailed': '貼り付けられるデータではありません',

  'error.notDiagram': 'C4 Canvas の図のデータが見つかりません',
  'error.unsupportedVersion': 'より新しい版の C4 Canvas で作られたファイルです',
  'error.tooLarge': '図が大きすぎます',
  'error.unknown': '読み込めない形式です',

  'help.title': '使い方',
  'help.basics': '基本の操作',
  'help.basic.add': '左の一覧から要素をクリックで追加、ドラッグで好きな場所に置く',
  'help.basic.connect': '要素にカーソルを当てて出る端の点をドラッグして、別の要素の上で離すと関係を引ける',
  'help.basic.edit': 'ダブルクリックか Enter で名前を編集。細かい項目は右の欄で編集',
  'help.basic.group': '要素を境界やデプロイメントノードの中に置くと、その中に含まれる',
  'help.basic.boundary': '境界は枠かタイトルをつかんで動かす。中をドラッグすると範囲選択になる',
  'help.basic.open': '書き出した JSON・Markdown・SVG・PNG（編集用データ入り）は「開く」かドロップで編集を続けられる',
  'help.shortcuts': 'キーボードショートカット',
  'help.privacy':
    '図のデータは、このブラウザの中（ローカルストレージ）だけに保存します。サーバーには送りません。共有リンクは、図のデータを URL の # より後ろに入れたものです。',
  'help.version': 'バージョン {version}',
  'help.source': 'ソースコードと不具合の報告：',
  'help.credits':
    'サンプルの図は、Simon Brown による C4 モデルの公式サイトにある「Internet Banking System」の例を、訳して配置を変えたものです（CC BY 4.0）。',

  'shortcut.tools': '選択 / 手のひら',
  'shortcut.insert': '人 / システム / コンテナ / DB / キュー / コンポーネント / 境界 / ノードを置く',
  'shortcut.pan': '画面を動かす',
  'shortcut.zoom': 'ズーム',
  'shortcut.fit': '全体を表示 / 選択を表示 / 100%',
  'shortcut.undo': '元に戻す / やり直す',
  'shortcut.clipboard': 'コピー / 切り取り / 貼り付け / 複製',
  'shortcut.selectAll': 'すべて選択',
  'shortcut.delete': '削除',
  'shortcut.nudge': '少し動かす（Shift で 10px）',
  'shortcut.edit': '名前を編集',
  'shortcut.duplicateDrag': '複製しながら動かす',
  'shortcut.noSnap': 'スナップせずに動かす',
  'shortcut.file': '保存（JSON） / 開く / 書き出し',
  'shortcut.escape': '選択の解除 / 操作の取り消し',
  'shortcut.help': 'この画面を開く',
  'key.drag': 'ドラッグ',
  'key.wheel': 'ホイール',

  'legend.title': '凡例',
  'legend.person': '人',
  'legend.personExt': '外部の人',
  'legend.system': 'ソフトウェアシステム',
  'legend.systemExt': '外部システム',
  'legend.container': 'コンテナ',
  'legend.containerExt': '外部コンテナ',
  'legend.component': 'コンポーネント',
  'legend.componentExt': '外部コンポーネント',
  'legend.boundary': '境界',
  'legend.deploymentNode': 'デプロイメントノード',
  'legend.relationship': '関係',

  'md.elements': '要素',
  'md.relationships': '関係',
  'md.name': '名前',
  'md.type': '種類',
  'md.technology': '技術',
  'md.description': '説明',
  'md.parent': '含まれる場所',
  'md.from': 'から',
  'md.to': 'へ',
  'md.external': '外部',

  'canvas.label': 'C4 図のキャンバス',
  'canvas.zoom': '表示倍率',
} as const;

export type MessageKey = keyof typeof ja;
type Messages = Record<MessageKey, string>;

const en: Messages = {
  'app.name': 'C4 Canvas',
  'app.tagline': 'Draw C4 model diagrams and export them to PNG, SVG, Markdown and more',

  'action.new': 'New',
  'action.open': 'Open',
  'action.save': 'Save',
  'action.export': 'Export',
  'action.share': 'Share link',
  'action.undo': 'Undo',
  'action.redo': 'Redo',
  'action.help': 'Help',
  'action.sample': 'Open sample',
  'action.delete': 'Delete',
  'action.duplicate': 'Duplicate',
  'action.zoomIn': 'Zoom in',
  'action.zoomOut': 'Zoom out',
  'action.zoomFit': 'Zoom to fit',
  'action.zoomReset': 'Zoom to 100%',
  'action.language': '日本語',
  'action.languageLabel': '日本語に切り替える',

  'tool.select': 'Select',
  'tool.hand': 'Hand (move the view)',

  'title.placeholder': 'Diagram title',

  'level.context': 'System Context diagram',
  'level.container': 'Container diagram',
  'level.component': 'Component diagram',
  'level.dynamic': 'Dynamic diagram',
  'level.deployment': 'Deployment diagram',

  'palette.title': 'Elements',
  'palette.section.systems': 'People and systems',
  'palette.section.containers': 'Containers and components',
  'palette.section.groups': 'Boundaries and deployment',
  'palette.hint': 'Click to add, or drag to place. Drag the dot on the edge of an element to draw a relationship.',

  'preset.person': 'Person',
  'preset.person-ext': 'External person',
  'preset.system': 'Software system',
  'preset.system-ext': 'External system',
  'preset.container': 'Container',
  'preset.container-db': 'Database',
  'preset.container-queue': 'Queue',
  'preset.container-ext': 'External container',
  'preset.component': 'Component',
  'preset.boundary-system': 'System boundary',
  'preset.boundary-container': 'Container boundary',
  'preset.boundary-enterprise': 'Enterprise boundary',
  'preset.deployment-node': 'Deployment node',

  'default.person': 'User',
  'default.system': 'Software System',
  'default.container': 'Container',
  'default.database': 'Database',
  'default.queue': 'Queue',
  'default.component': 'Component',
  'default.boundary.system': 'System',
  'default.boundary.container': 'Container',
  'default.boundary.enterprise': 'Enterprise',
  'default.boundary.generic': 'Group',
  'default.deploymentNode': 'Node',
  'default.relationship': 'Uses',
  'default.title': 'Untitled diagram',

  'type.person': 'Person',
  'type.system': 'Software system',
  'type.container': 'Container',
  'type.component': 'Component',
  'type.boundary': 'Boundary',
  'type.deploymentNode': 'Deployment node',
  'boundary.enterprise': 'Enterprise',
  'boundary.system': 'Software system',
  'boundary.container': 'Container',
  'boundary.generic': 'Other',
  'shape.box': 'Box',
  'shape.database': 'Database',
  'shape.queue': 'Queue',

  'inspector.diagram': 'Diagram',
  'inspector.title': 'Title',
  'inspector.level': 'Diagram type',
  'inspector.stats': '{nodes} elements, {relationships} relationships',
  'inspector.name': 'Name',
  'inspector.type': 'Type',
  'inspector.kind': 'Boundary type',
  'inspector.technology': 'Technology',
  'inspector.typeLabel': 'Type label',
  'inspector.description': 'Description',
  'inspector.external': 'External (outside the scope)',
  'inspector.shape': 'Shape',
  'inspector.alias': 'Identifier in code',
  'inspector.aliasPlaceholder': 'Generated from the name',
  'inspector.aliasHint': 'Used when exporting to Mermaid, PlantUML and Structurizr',
  'inspector.aliasInvalid': 'Use letters, digits and _, starting with a letter or _',
  'inspector.aliasReserved': 'This is a reserved word',
  'inspector.aliasDuplicate': 'Another element uses this identifier',
  'inspector.geometry': 'Position and size',
  'inspector.relationship': 'Relationship',
  'inspector.from': 'From',
  'inspector.to': 'To',
  'inspector.swap': 'Swap direction',
  'inspector.bidirectional': 'Bidirectional',
  'inspector.order': 'Order',
  'inspector.orderHint': 'The step number in dynamic diagrams',
  'inspector.selected': '{count} selected',
  'inspector.align': 'Align',
  'inspector.distribute': 'Distribute',
  'inspector.tipsTitle': 'Tips',
  'inspector.tips':
    'Double-click an element to rename it. Put elements inside a boundary to nest them. Shift-click to select several elements.',

  'align.left': 'Align left',
  'align.hcenter': 'Align horizontal centers',
  'align.right': 'Align right',
  'align.top': 'Align top',
  'align.vcenter': 'Align vertical centers',
  'align.bottom': 'Align bottom',
  'distribute.horizontal': 'Distribute horizontally',
  'distribute.vertical': 'Distribute vertically',

  'empty.title': 'Draw a C4 model diagram',
  'empty.body':
    'Pick elements from the left panel, then drag the dot on the edge of an element to draw a relationship. Export the result to PNG, SVG, Markdown and more.',
  'empty.sample': 'Open sample',
  'empty.privacy': 'Your diagram stays in this browser. Nothing is sent anywhere.',

  'export.title': 'Export',
  'export.format.png': 'PNG',
  'export.format.svg': 'SVG',
  'export.format.markdown': 'Markdown',
  'export.format.plantuml': 'C4-PlantUML',
  'export.format.structurizr': 'Structurizr DSL',
  'export.format.json': 'JSON',
  'export.about.png': 'An image for documents and slides.',
  'export.about.svg': 'An image that stays sharp at any size.',
  'export.about.markdown':
    'A Mermaid C4 diagram plus tables of elements and relationships. GitHub renders it as a diagram. Mermaid lays the diagram out itself, so it will not match the canvas exactly. Empty boundaries and nodes are left out because Mermaid cannot draw them.',
  'export.about.plantuml': 'C4-PlantUML code. PlantUML lays the diagram out itself.',
  'export.about.structurizr':
    'A Structurizr DSL workspace. Containers outside a system boundary are put in a software system named after the diagram title.',
  'export.about.json': 'A file to keep editing later. Load it with Open.',
  'export.scale': 'Scale',
  'export.background': 'Background',
  'export.background.white': 'White',
  'export.background.transparent': 'Transparent',
  'export.includeTitle': 'Include the title',
  'export.includeLegend': 'Include a legend',
  'export.selectionOnly': 'Selected elements only',
  'export.embed': 'Embed the diagram data (so you can open it again to keep editing)',
  'export.download': 'Download',
  'export.copy': 'Copy',
  'export.copyImage': 'Copy image',
  'export.close': 'Close',
  'export.empty': 'The diagram has no elements.',

  'toast.saved': 'Saved {name}',
  'toast.copied': 'Copied',
  'toast.copyFailed': 'Could not copy',
  'toast.opened': 'Opened {name} (Undo to go back)',
  'toast.openFailed': 'Could not open the file: {reason}',
  'toast.linkCopied': 'Share link copied. The link contains the diagram itself',
  'toast.linkLong': 'The link is long and may be cut off by some apps. Consider saving a JSON file too',
  'toast.newDiagram': 'Started a new diagram (Undo to go back)',
  'toast.sharedLoaded': 'Opened the shared diagram (Undo to go back to yours)',
  'toast.sampleLoaded': 'Opened the sample (Undo to go back)',
  'toast.exported': 'Exported {name}',
  'toast.pasteFailed': 'Nothing to paste',

  'error.notDiagram': 'No C4 Canvas diagram was found in the file',
  'error.unsupportedVersion': 'The file was made with a newer version of C4 Canvas',
  'error.tooLarge': 'The diagram is too large',
  'error.unknown': 'Unsupported file',

  'help.title': 'Help',
  'help.basics': 'Basics',
  'help.basic.add': 'Click an element in the left panel to add it, or drag it where you want it',
  'help.basic.connect': 'Hover an element and drag one of the dots on its edges onto another element to add a relationship',
  'help.basic.edit': 'Double-click or press Enter to rename. Edit everything else in the right panel',
  'help.basic.group': 'Put elements inside a boundary or deployment node to nest them',
  'help.basic.boundary': 'Move a boundary by its border or title. Dragging inside it selects an area',
  'help.basic.open': 'Open exported JSON, Markdown, SVG or PNG files (with embedded data) to keep editing. Dropping a file works too',
  'help.shortcuts': 'Keyboard shortcuts',
  'help.privacy':
    'Your diagram is stored only in this browser (local storage) and is never sent to a server. A share link carries the diagram after the # in the URL.',
  'help.version': 'Version {version}',
  'help.source': 'Source code and issues:',
  'help.credits':
    'The sample diagram is adapted (translated and re-laid out) from the Internet Banking System example by Simon Brown on the official C4 model website (CC BY 4.0).',

  'shortcut.tools': 'Select / Hand',
  'shortcut.insert': 'Place a person / system / container / database / queue / component / boundary / node',
  'shortcut.pan': 'Move the view',
  'shortcut.zoom': 'Zoom',
  'shortcut.fit': 'Zoom to fit / to selection / to 100%',
  'shortcut.undo': 'Undo / Redo',
  'shortcut.clipboard': 'Copy / Cut / Paste / Duplicate',
  'shortcut.selectAll': 'Select all',
  'shortcut.delete': 'Delete',
  'shortcut.nudge': 'Nudge (10px with Shift)',
  'shortcut.edit': 'Rename',
  'shortcut.duplicateDrag': 'Duplicate while dragging',
  'shortcut.noSnap': 'Drag without snapping',
  'shortcut.file': 'Save (JSON) / Open / Export',
  'shortcut.escape': 'Clear the selection / cancel',
  'shortcut.help': 'Open this help',
  'key.drag': 'drag',
  'key.wheel': 'wheel',

  'legend.title': 'Legend',
  'legend.person': 'Person',
  'legend.personExt': 'External person',
  'legend.system': 'Software system',
  'legend.systemExt': 'External system',
  'legend.container': 'Container',
  'legend.containerExt': 'External container',
  'legend.component': 'Component',
  'legend.componentExt': 'External component',
  'legend.boundary': 'Boundary',
  'legend.deploymentNode': 'Deployment node',
  'legend.relationship': 'Relationship',

  'md.elements': 'Elements',
  'md.relationships': 'Relationships',
  'md.name': 'Name',
  'md.type': 'Type',
  'md.technology': 'Technology',
  'md.description': 'Description',
  'md.parent': 'Inside',
  'md.from': 'From',
  'md.to': 'To',
  'md.external': 'external',

  'canvas.label': 'C4 diagram canvas',
  'canvas.zoom': 'Zoom level',
};

export type Lang = 'ja' | 'en';

const MESSAGES: Record<Lang, Messages> = { ja, en };
const STORAGE_KEY = 'c4-canvas.lang';

let current: Lang = 'en';
const listeners = new Set<(lang: Lang) => void>();

export function detectLang(): Lang {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (stored === 'ja' || stored === 'en') return stored;
  } catch {
    // Storage can be unavailable (private mode, blocked cookies).
  }
  const preferred = typeof navigator !== 'undefined' ? navigator.language : 'en';
  return preferred.toLowerCase().startsWith('ja') ? 'ja' : 'en';
}

export function getLang(): Lang {
  return current;
}

export function setLang(lang: Lang, persist = true): void {
  current = lang;
  if (persist) {
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // Ignore: the choice just won't be remembered.
    }
  }
  if (typeof document !== 'undefined') document.documentElement.lang = lang;
  for (const listener of listeners) listener(lang);
}

export function onLangChange(listener: (lang: Lang) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function t(key: MessageKey, params?: Record<string, string | number>, lang: Lang = current): string {
  const template = MESSAGES[lang][key];
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    params[name] !== undefined ? String(params[name]) : match,
  );
}
