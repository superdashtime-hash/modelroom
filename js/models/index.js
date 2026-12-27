// Model registry: a scene names a type, this maps it to code, loaded only when needed.
const load = n => () => import(`./${n}.js`);
export const MODELS = Object.fromEntries(['heart', 'orbit', 'molecule', 'globe', 'surface', 'sky', 'particles', 'fraction', 'cell', 'wave', 'atom', 'solids', 'circle', 'dna', 'lattice', 'blocks', 'graph', 'none'].map(n => [n, load(n)]));
