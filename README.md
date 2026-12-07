# C4 Canvas

C4 モデルの図をブラウザで描いて、PNG・SVG・Markdown（Mermaid）・C4-PlantUML・Structurizr DSL・JSON で書き出すツールです。図のデータはブラウザの外に出ません。

**https://bmf-san.github.io/c4-canvas/** で、インストールせずに使えます。

[English](#english)

![C4 Canvas の画面](docs/screenshot.png)

## できること

- **キャンバスで描く**：一覧から要素を置き、要素の端の点をドラッグして関係を引きます。移動、8 方向のサイズ変更、範囲選択、整列と等間隔の配置、ほかの要素やグリッドへのスナップ、ズームとスクロール、元に戻す・やり直すに対応しています。
- **C4 モデルの要素**：人、ソフトウェアシステム、コンテナ、コンポーネント、エンタープライズ境界・システム境界・コンテナ境界、デプロイメントノードを描けます。人・システム・コンテナ・コンポーネントは外部にでき、人以外はデータベースとキューの形も選べます。要素を境界の中に置くと、その境界に含まれます。
- **5 種類の図**：システムコンテキスト図、コンテナ図、コンポーネント図、ダイナミック図（関係に番号が付く）、デプロイメント図を描けます。
- **書き出し**：PNG、SVG、Markdown、C4-PlantUML、Structurizr DSL、JSON の 6 形式で書き出せます。
- **開き直し**：書き出した JSON・Markdown・SVG・PNG は、「開く」かキャンバスへのドロップで、編集を続けられます。SVG と PNG は、編集用のデータを埋め込んだ場合に限ります。
- **リンクで共有**：図をまるごと URL に入れて共有できます。
- **日本語と英語**：画面の言語を切り替えられます。

## 書き出しの形式

| 形式 | 中身 | 補足 |
| --- | --- | --- |
| PNG | 画像（1〜3 倍、白か透明の背景、タイトルと凡例を入れるか選べる） | 編集用のデータを PNG の tEXt チャンクに埋め込めます |
| SVG | 拡大しても粗くならない画像 | 編集用のデータを `<metadata>` に埋め込めます |
| Markdown | Mermaid の C4 図と、要素・関係の表 | GitHub ではそのまま図として表示されます。配置は Mermaid が決めるので、キャンバスと同じにはなりません。中が空の境界とノードは Mermaid で描けないので、コメントにして省きます。同じ 2 つの要素を同じ向きに結ぶ関係は Mermaid で 1 本しか描けないので、ラベルを「 / 」でつないで 1 本にまとめます。ダイナミック図でまとめたときは、番号がずれないよう、C4Dynamic ではなく番号を書いたラベルにします。編集用のデータは、表示されない HTML コメントに入ります |
| C4-PlantUML | `@startuml` から始まるコード | PlantUML の標準ライブラリ（`!include <C4/...>`）を使うので、ネットにつながなくても描けます |
| Structurizr DSL | `workspace` のコード（model と view） | システム境界はソフトウェアシステムに、コンテナ境界はコンテナになります。境界の外にあるコンテナは、図のタイトルの名前のシステムにまとめます。同じスコープの同じ名前の要素は 1 つにまとめるので、デプロイ図で同じコンテナを複数のノードに置くと、1 つのコンテナの複数のインスタンスになります |
| JSON | 編集用のデータ | 「開く」で読み込めます |

Mermaid・PlantUML・Structurizr のコードで使う ID は、要素の名前から作ります。名前に英数字がないときは `person1` のような ID になります。右の欄の「コードでの ID」で指定もできます。

## データの扱い

- 図はこのブラウザのローカルストレージにだけ保存します。サーバーには送りません。
- 公開するビルドは Content Security Policy で `connect-src 'none'` にしています。アプリからは外部と通信できません。
- 共有リンクは、図のデータを URL の `#` より後ろに入れたものです。`#` より後ろはサーバーに送られません。ただし、リンクを受け取った人は図を見られます。
- 開いたファイルや共有リンクの中身は、形式と大きさを確かめてから使います。

## キーボードショートカット

`⌘` は Windows と Linux では `Ctrl` です。

| キー | 操作 |
| --- | --- |
| `V` / `H` | 選択 / 手のひら |
| `P` `S` `C` `D` `Q` `O` `B` `N` | 人 / システム / コンテナ / データベース / キュー / コンポーネント / システム境界 / デプロイメントノードを置く |
| `Space` を押しながらドラッグ | 画面を動かす |
| `⌘` を押しながらホイール、ピンチ | ズーム |
| `⇧1` / `⇧2` / `⇧0` | 全体を表示 / 選択を表示 / 100% |
| `⌘Z` / `⇧⌘Z` | 元に戻す / やり直す |
| `⌘C` / `⌘X` / `⌘V` / `⌘D` | コピー / 切り取り / 貼り付け / 複製 |
| `⌘A` | すべて選択 |
| `Delete` | 削除 |
| 矢印キー | 1px 動かす（`⇧` で 10px） |
| `Enter` | 名前を編集 |
| `⌥` を押しながらドラッグ | 複製しながら動かす |
| `⌘` を押しながらドラッグ | スナップせずに動かす |
| `⌘S` / `⌘O` / `⌘E` | 保存（JSON） / 開く / 書き出し |
| `Esc` | 選択の解除、操作の取り消し |
| `?` | 使い方を開く |

## 開発

Node.js 26.2.0（`.node-version`）を使います。

```sh
npm install
npm run dev       # 開発サーバー
npm test          # 単体テスト（Vitest）
npm run build     # 型検査のあと dist/ にビルド
npm run preview   # ビルドしたものを確かめる
```

実行時の依存はありません。開発時だけ Vite・TypeScript・Vitest を使います。

| ディレクトリ | 中身 |
| --- | --- |
| `src/model/` | 図のデータ、操作、読み込んだデータの検証。どの境界に含まれるかは位置から決めます |
| `src/render/` | SVG の描画。画面と書き出しで同じ関数を使うので、書き出した画像は画面と同じ見た目になります |
| `src/io/` | 書き出しと読み込み、共有リンク、ローカルストレージ |
| `src/editor/` | 編集画面（キャンバス、一覧、右の欄、ダイアログ） |
| `tests/` | 単体テスト |

## GitHub Pages への公開

`.github/workflows/pages.yml` が、main への push でテストとビルドを行い、GitHub Pages に公開します。プルリクエストではテストとビルドだけを行います。リポジトリの Settings → Pages で、Source を「GitHub Actions」にしてください。ビルドは相対パスで参照するので、リポジトリの名前を変えても動きます。

## クレジットとライセンス

- コードは MIT ライセンスです（[LICENSE](LICENSE)）。
- サンプルの図（`src/model/sample.ts`）は、Simon Brown による [C4 モデルの公式サイト](https://c4model.com/)にある「Internet Banking System」の例を、訳して配置を変えたものです。元の図と同じ [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) で提供します。
- 要素の色は、C4-PlantUML と Structurizr の C4 の配色にならっています。
- C4 モデルは Simon Brown が考案したものです。このツールは非公式のもので、C4 モデルの作者とは関係ありません。

---

## English

**Try it at https://bmf-san.github.io/c4-canvas/** — no installation needed.

C4 Canvas is a browser-based editor for [C4 model](https://c4model.com/) diagrams. Draw people, software systems, containers, components, boundaries and deployment nodes on a canvas with drag and drop, then export to PNG, SVG, Markdown (Mermaid), C4-PlantUML, Structurizr DSL or JSON. Your diagram never leaves your browser.

- **Edit on a canvas**: drag elements from the palette, drag the dots on the edge of an element to draw relationships, move, resize, marquee-select, align and distribute, snap to other elements and the grid, zoom and pan, undo and redo.
- **All C4 diagram types**: system context, container, component, dynamic (numbered relationships) and deployment diagrams. Put an element inside a boundary to nest it.
- **Export**: PNG and SVG (with optional title and legend), Markdown with a Mermaid C4 diagram that GitHub renders, C4-PlantUML using the PlantUML standard library, a Structurizr DSL workspace, and JSON.
- **Round trip**: open exported JSON, Markdown, SVG or PNG files (SVG and PNG when exported with the embedded data) to keep editing.
- **Share links**: the whole diagram goes into the URL fragment, which browsers never send to the server.
- **Privacy**: diagrams are stored only in your browser's local storage, and the production build sets a Content Security Policy with `connect-src 'none'`.
- **Japanese and English UI**.

### Development

```sh
npm install
npm run dev
npm test
npm run build
```

There are no runtime dependencies; Vite, TypeScript and Vitest are used for development only. `.github/workflows/pages.yml` tests, builds and deploys `main` to GitHub Pages (set Settings → Pages → Source to "GitHub Actions").

### Credits and license

- The code is licensed under the MIT License ([LICENSE](LICENSE)).
- The sample diagram (`src/model/sample.ts`) is adapted (translated and re-laid out) from the Internet Banking System example by Simon Brown on the [official C4 model website](https://c4model.com/), and is shared under the same [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) license.
- Element colors follow the C4 palettes of C4-PlantUML and Structurizr.
- The C4 model was created by Simon Brown. C4 Canvas is an unofficial tool and is not affiliated with the C4 model's author.
