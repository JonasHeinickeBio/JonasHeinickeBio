// Counts how often topics appear, alone and together, in ME/CFS titles and abstracts on
// Europe PMC and lays them out as a graph. Run manually with `npm run map`; the JSON is
// committed because a run needs several hundred requests.
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const out = fileURLToPath(new URL('../src/data/literature-map.json', import.meta.url));
const API = 'https://www.ebi.ac.uk/europepmc/webservices/rest/search';
const any = (...terms) => `(${terms.map((t) => `TITLE_ABS:"${t}"`).join(' OR ')})`;
const BASE = any('chronic fatigue syndrome', 'myalgic encephalomyelitis', 'ME/CFS');

// `small: true` topics are also shown in the narrow layout for phones.
const TOPICS = [
  { id: 'pem', label: 'Post-exertional malaise', group: 'symptom', small: true, q: any('post-exertional malaise', 'postexertional malaise', 'post-exertional symptom exacerbation') },
  { id: 'cognition', label: 'Brain fog', group: 'symptom', small: true, q: any('brain fog', 'cognitive impairment', 'cognitive dysfunction') },
  { id: 'sleep', label: 'Sleep', group: 'symptom', small: true, q: any('unrefreshing sleep', 'sleep disturbance', 'sleep disturbances', 'sleep quality', 'insomnia') },
  { id: 'pain', label: 'Pain', group: 'symptom', small: true, q: any('pain', 'myalgia') },
  { id: 'orthostatic', label: 'Orthostatic intolerance', group: 'symptom', small: true, q: any('orthostatic intolerance', 'postural orthostatic tachycardia syndrome', 'postural tachycardia syndrome') },
  { id: 'depression', label: 'Depression', group: 'symptom', q: any('depression', 'depressive symptoms') },
  { id: 'nk', label: 'NK cells', group: 'biology', small: true, q: any('natural killer', 'NK cell', 'NK cells') },
  { id: 'mito', label: 'Mitochondria', group: 'biology', small: true, q: any('mitochondria', 'mitochondrial') },
  { id: 'autoab', label: 'Autoantibodies', group: 'biology', small: true, q: any('autoantibodies', 'autoantibody') },
  { id: 'cytokines', label: 'Cytokines', group: 'biology', small: true, q: any('cytokine', 'cytokines') },
  { id: 'gut', label: 'Gut microbiome', group: 'biology', q: any('microbiome', 'microbiota') },
  { id: 'endothelium', label: 'Endothelium', group: 'biology', q: any('endothelial', 'endothelium') },
  { id: 'cortisol', label: 'Cortisol', group: 'biology', q: any('cortisol', 'HPA axis', 'hypothalamic-pituitary-adrenal') },
  { id: 'autonomic', label: 'Autonomic nervous system', group: 'biology', q: any('autonomic', 'dysautonomia', 'heart rate variability') },
  { id: 'oxidative', label: 'Oxidative stress', group: 'biology', q: any('oxidative stress') },
  { id: 'metabolomics', label: 'Metabolomics', group: 'biology', q: any('metabolomics', 'metabolomic', 'metabolites') },
  { id: 'longcovid', label: 'Long COVID', group: 'condition', small: true, q: any('long COVID', 'post-COVID', 'post-acute sequelae') },
  { id: 'ebv', label: 'Epstein–Barr virus', group: 'condition', small: true, q: any('Epstein-Barr', 'EBV') },
  { id: 'hhv6', label: 'HHV-6', group: 'condition', q: any('HHV-6', 'human herpesvirus 6', 'human herpesvirus-6') },
  { id: 'enterovirus', label: 'Enteroviruses', group: 'condition', q: any('enterovirus', 'enteroviruses', 'enteroviral') },
  { id: 'fibromyalgia', label: 'Fibromyalgia', group: 'condition', small: true, q: any('fibromyalgia') },
  { id: 'ibs', label: 'Irritable bowel', group: 'condition', q: any('irritable bowel') },
  { id: 'cbt', label: 'Behavioural therapy', group: 'treatment', q: any('cognitive behaviour therapy', 'cognitive behavior therapy', 'cognitive behavioural therapy', 'cognitive behavioral therapy') },
  { id: 'exercise', label: 'Graded exercise', group: 'treatment', q: any('graded exercise') },
  { id: 'pacing', label: 'Pacing', group: 'treatment', q: any('pacing') },
  { id: 'rituximab', label: 'Rituximab', group: 'treatment', q: any('rituximab') },
];

async function count(query, attempt = 1) {
  const params = new URLSearchParams({ query, format: 'json', pageSize: '1', resultType: 'idlist' });
  try {
    const res = await fetch(`${API}?${params}`, { signal: AbortSignal.timeout(60_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const { hitCount } = await res.json();
    if (typeof hitCount !== 'number') throw new Error('no hitCount in response');
    return hitCount;
  } catch (err) {
    if (attempt === 4) throw new Error(`Europe PMC query failed: ${query}`, { cause: err });
    await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
    return count(query, attempt + 1);
  }
}

async function pool(jobs, size = 6) {
  const results = [];
  let next = 0;
  await Promise.all(
    Array.from({ length: size }, async () => {
      while (next < jobs.length) {
        const i = next++;
        results[i] = await jobs[i]();
      }
    }),
  );
  return results;
}

const total = await count(BASE);
const papers = await pool(TOPICS.map((t) => () => count(`${BASE} AND ${t.q}`)));
const nodes = TOPICS.map(({ q, small = false, ...t }, i) => ({ ...t, small, papers: papers[i], query: `${BASE} AND ${q}` }));

const pairs = TOPICS.flatMap((a, i) => TOPICS.slice(i + 1).map((b) => [a, b]));
const shared = await pool(pairs.map(([a, b]) => () => count(`${BASE} AND ${a.q} AND ${b.q}`)));
const size = Object.fromEntries(nodes.map((n) => [n.id, n.papers]));
const allLinks = pairs.map(([a, b], i) => ({
  source: a.id,
  target: b.id,
  papers: shared[i],
  // Observed over expected co-mentions, so frequent topics do not link to everything.
  lift: Number(((shared[i] * total) / (size[a.id] * size[b.id])).toFixed(2)),
}));

writeFileSync(out, JSON.stringify({ date: new Date().toISOString().slice(0, 10), total, nodes, links: allLinks }, null, 1) + '\n');
console.log(`${total} papers, ${nodes.length} topics, ${allLinks.length} pairs`);
