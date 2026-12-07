import { withComputedParents } from './geometry';
import type { Diagram, DiagramNode, Relationship } from './types';

type Lang = 'ja' | 'en';
type Text = Record<Lang, string>;

interface NodeSpec {
  id: string;
  alias: string;
  type: DiagramNode['type'];
  name: Text;
  description?: Text;
  technology?: string;
  external?: boolean;
  shape?: DiagramNode['shape'];
  boundaryKind?: DiagramNode['boundaryKind'];
  rect: [number, number, number, number];
}

const NODES: NodeSpec[] = [
  {
    id: 'n_boundary',
    alias: 'internetBanking',
    type: 'boundary',
    boundaryKind: 'system',
    name: { en: 'Internet Banking System', ja: 'インターネットバンキングシステム' },
    rect: [40, 300, 1200, 720],
  },
  {
    id: 'n_customer',
    alias: 'customer',
    type: 'person',
    name: { en: 'Personal Banking Customer', ja: '個人の顧客' },
    description: {
      en: 'A customer of the bank, with personal bank accounts.',
      ja: '個人の銀行口座を持つ、銀行の顧客。',
    },
    rect: [530, -40, 220, 200],
  },
  {
    id: 'n_web',
    alias: 'webApp',
    type: 'container',
    technology: 'Java, Spring MVC',
    name: { en: 'Web Application', ja: 'Web アプリケーション' },
    description: {
      en: 'Delivers the static content and the Internet banking single page application.',
      ja: '静的コンテンツと、シングルページアプリケーションを配信する。',
    },
    rect: [80, 380, 240, 150],
  },
  {
    id: 'n_spa',
    alias: 'spa',
    type: 'container',
    technology: 'JavaScript, Angular',
    name: { en: 'Single-Page Application', ja: 'シングルページアプリケーション' },
    description: {
      en: 'Provides all of the Internet banking functionality to customers via their web browser.',
      ja: 'Web ブラウザで、インターネットバンキングのすべての機能を提供する。',
    },
    rect: [520, 380, 240, 150],
  },
  {
    id: 'n_mobile',
    alias: 'mobileApp',
    type: 'container',
    technology: 'Xamarin',
    name: { en: 'Mobile App', ja: 'モバイルアプリ' },
    description: {
      en: 'Provides a limited subset of the Internet banking functionality to customers via their mobile device.',
      ja: 'モバイル端末で、インターネットバンキングの機能の一部を提供する。',
    },
    rect: [960, 380, 240, 150],
  },
  {
    id: 'n_api',
    alias: 'apiApp',
    type: 'container',
    technology: 'Java, Spring MVC',
    name: { en: 'API Application', ja: 'API アプリケーション' },
    description: {
      en: 'Provides Internet banking functionality via a JSON/HTTPS API.',
      ja: 'JSON/HTTPS の API で、インターネットバンキングの機能を提供する。',
    },
    rect: [520, 600, 240, 150],
  },
  {
    id: 'n_db',
    alias: 'db',
    type: 'container',
    shape: 'database',
    technology: 'Oracle Database Schema',
    name: { en: 'Database', ja: 'データベース' },
    description: {
      en: 'Stores user registration information, hashed authentication credentials, access logs, etc.',
      ja: '利用者の登録情報、ハッシュ化した認証情報、アクセスログなどを保存する。',
    },
    rect: [520, 820, 240, 150],
  },
  {
    id: 'n_email',
    alias: 'emailSystem',
    type: 'system',
    external: true,
    name: { en: 'E-mail System', ja: '電子メールシステム' },
    description: {
      en: 'The internal Microsoft Exchange e-mail system.',
      ja: '社内の Microsoft Exchange の電子メールシステム。',
    },
    rect: [1400, 440, 240, 150],
  },
  {
    id: 'n_mainframe',
    alias: 'mainframe',
    type: 'system',
    external: true,
    name: { en: 'Mainframe Banking System', ja: 'メインフレームの勘定系システム' },
    description: {
      en: 'Stores all of the core banking information about customers, accounts, transactions, etc.',
      ja: '顧客、口座、取引など、勘定系の中核となる情報をすべて保存する。',
    },
    rect: [1400, 660, 240, 150],
  },
];

// [source, target, description, technology, position of the label along the line]
const RELATIONSHIPS: Array<[string, string, Text, string, number?]> = [
  ['n_customer', 'n_web', { en: 'Visits bigbank.com/ib using', ja: 'bigbank.com/ib にアクセスする' }, 'HTTPS'],
  ['n_customer', 'n_spa', { en: 'Views account balances, and makes payments using', ja: '口座の残高を見て、支払いをする' }, ''],
  ['n_customer', 'n_mobile', { en: 'Views account balances, and makes payments using', ja: '口座の残高を見て、支払いをする' }, ''],
  ['n_web', 'n_spa', { en: "Delivers to the customer's web browser", ja: '顧客の Web ブラウザに配信する' }, ''],
  ['n_spa', 'n_api', { en: 'Makes API calls to', ja: 'API を呼び出す' }, 'JSON/HTTPS'],
  ['n_mobile', 'n_api', { en: 'Makes API calls to', ja: 'API を呼び出す' }, 'JSON/HTTPS'],
  ['n_api', 'n_db', { en: 'Reads from and writes to', ja: '読み書きする' }, 'SQL/TCP'],
  ['n_api', 'n_email', { en: 'Sends e-mail using', ja: '電子メールを送る' }, 'SMTP'],
  ['n_api', 'n_mainframe', { en: 'Makes API calls to', ja: 'API を呼び出す' }, 'XML/HTTPS'],
  ['n_email', 'n_customer', { en: 'Sends e-mails to', ja: '電子メールを送る' }, '', 0.12],
];

/**
 * The container diagram of the "Internet Banking System" example by Simon Brown, adapted (translated and
 * re-laid out) from https://c4model.com/ and licensed under CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/).
 */
export function sampleDiagram(lang: Lang): Diagram {
  const nodes: DiagramNode[] = NODES.map((s) => ({
    id: s.id,
    type: s.type,
    name: s.name[lang],
    description: s.description?.[lang] ?? '',
    technology: s.technology ?? '',
    external: s.external ?? false,
    shape: s.shape ?? 'box',
    boundaryKind: s.boundaryKind ?? 'system',
    alias: s.alias,
    x: s.rect[0],
    y: s.rect[1],
    w: s.rect[2],
    h: s.rect[3],
    parentId: null,
  }));
  const relationships: Relationship[] = RELATIONSHIPS.map(([sourceId, targetId, description, technology, labelT], i) => ({
    id: `r_sample${i + 1}`,
    sourceId,
    targetId,
    description: description[lang],
    technology,
    bidirectional: false,
    order: i + 1,
    labelT: labelT ?? 0.5,
  }));
  return withComputedParents({
    format: 'c4-canvas',
    version: 1,
    title: lang === 'ja' ? 'インターネットバンキングシステムのコンテナ図' : 'Internet Banking System - Containers',
    level: 'container',
    nodes,
    relationships,
  });
}
