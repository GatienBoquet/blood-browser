// The same app in a bundle of ordinary size for a large product: most of its code never runs.
import * as echarts from 'echarts';
import * as three from 'three';
import './app.jsx';
window.libraries = [echarts, three];
