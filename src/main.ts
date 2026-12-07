import './styles.css';
import { App } from './app';
import { detectLang, setLang } from './i18n';
import { createCanvasMeasure, setMeasure } from './render/text';

const measure = createCanvasMeasure();
if (measure) setMeasure(measure);
setLang(detectLang(), false);

const root = document.getElementById('app');
if (root) new App(root);
