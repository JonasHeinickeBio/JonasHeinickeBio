import data from '../data/literature-map.json';

export type Group = 'symptom' | 'biology' | 'condition' | 'treatment';

export interface MapNode {
  id: string;
  label: string;
  group: Group;
  papers: number;
  query: string;
  x: number;
  y: number;
  r: number;
}

export interface MapLink {
  source: MapNode;
  target: MapNode;
  papers: number;
}

export interface MapOptions {
  width: number;
  height: number;
  fontSize: number;
  maxRadius: number;
  /** Only the topics flagged `small`, for phones. */
  small: boolean;
}

const LINKS_PER_NODE = 3;
const MIN_SHARED = 5;

/** Topics joined to the ones they share abstracts with most, relative to how common both are. */
function pickLinks(ids: Set<string>) {
  const pool = data.links
    .filter((l) => ids.has(l.source) && ids.has(l.target) && l.papers >= MIN_SHARED && l.lift > 1)
    .sort((a, b) => b.lift * Math.log(b.papers) - a.lift * Math.log(a.papers));
  const picked = new Set<(typeof pool)[number]>();
  for (const id of ids) {
    pool
      .filter((l) => l.source === id || l.target === id)
      .slice(0, LINKS_PER_NODE)
      .forEach((l) => picked.add(l));
  }
  return [...picked];
}

/** Force layout that treats each circle and its label as one box. Same input, same picture. */
export function layoutMap({ width, height, fontSize, maxRadius, small }: MapOptions) {
  const topics = data.nodes.filter((n) => !small || n.small);
  const largest = Math.max(...topics.map((n) => n.papers));
  const labelHeight = fontSize * 1.5;

  const nodes = topics.map((n, i) => {
    const angle = (i / topics.length) * Math.PI * 2;
    const r = Math.max(4, Math.sqrt(n.papers / largest) * maxRadius);
    return {
      id: n.id,
      label: n.label,
      group: n.group as Group,
      papers: n.papers,
      query: n.query,
      r,
      halfWidth: Math.max(r, n.label.length * fontSize * 0.29) + 7,
      halfHeight: r + labelHeight / 2 + 5,
      // Centre of the box, not of the circle
      x: width / 2 + Math.cos(angle) * width * 0.35,
      y: height / 2 + Math.sin(angle) * height * 0.35,
    };
  });
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const links = pickLinks(new Set(byId.keys())).map((l) => ({
    source: byId.get(l.source)!,
    target: byId.get(l.target)!,
    papers: l.papers,
  }));

  const steps = 900;
  for (let step = 0; step < steps; step++) {
    const heat = 1 - step / steps;
    for (const { source, target } of links) {
      const dx = target.x - source.x;
      const dy = target.y - source.y;
      const pull = 0.03 * heat;
      source.x += dx * pull;
      source.y += dy * pull;
      target.x -= dx * pull;
      target.y -= dy * pull;
    }
    nodes.forEach((a, i) => {
      for (const b of nodes.slice(i + 1)) {
        const dx = b.x - a.x || 0.01;
        const dy = b.y - a.y || 0.01;
        const distance = Math.hypot(dx, dy);
        const push = (heat * 0.007 * width * height) / nodes.length / distance ** 2;
        a.x -= dx * push;
        a.y -= dy * push;
        b.x += dx * push;
        b.y += dy * push;

        const overlapX = a.halfWidth + b.halfWidth - Math.abs(b.x - a.x);
        const overlapY = a.halfHeight + b.halfHeight - Math.abs(b.y - a.y);
        if (overlapX > 0 && overlapY > 0) {
          if (overlapX < overlapY) {
            const shift = (Math.sign(dx) * overlapX) / 2;
            a.x -= shift;
            b.x += shift;
          } else {
            const shift = (Math.sign(dy) * overlapY) / 2;
            a.y -= shift;
            b.y += shift;
          }
        }
      }
    });
    for (const n of nodes) {
      n.x = Math.min(width - n.halfWidth, Math.max(n.halfWidth, n.x));
      n.y = Math.min(height - n.halfHeight, Math.max(n.halfHeight, n.y));
    }
  }

  // From box centre to circle centre
  for (const n of nodes) n.y -= labelHeight / 2;
  return { nodes: nodes as MapNode[], links: links as MapLink[] };
}

export const mapMeta = { total: data.total, date: new Date(data.date) };
export const mapTable = [...data.nodes].sort((a, b) => b.papers - a.papers);
export const europePmcUrl = (query: string) => `https://europepmc.org/search?query=${encodeURIComponent(query)}`;
