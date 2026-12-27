// Topics without a 3D model still run through the same app: an empty stage behind the page.
import { kit } from './kit.js';
export default async function create() { const { group, parts } = kit(); return { group, parts, pickables: [], anchor: () => false, update() {}, measure: () => ({}) }; }
