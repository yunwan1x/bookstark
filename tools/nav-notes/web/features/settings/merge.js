import { genId } from '../../ui/dom.js';
import { safeUrl } from '../navigation/links.js';

// Keep local records on conflicts. Imported references follow the remapped IDs.
export function mergeData(current, incoming) {
  const result = structuredClone(current);
  const environments = new Map();
  const links = new Map();
  const unique = (list, id) => list.some((item) => item.id === id) ? genId() : id;
  for (const env of incoming.envs) {
    const same = result.envs.find((x) => x.name === env.name);
    const id = same?.id || unique(result.envs, env.id);
    environments.set(env.id, id);
    if (!same) result.envs.push({ ...env, id });
  }
  const mapLink = (link) => ({
    ...link,
    envUrls: Object.fromEntries(Object.entries(link.envUrls || {}).map(
      ([id, url]) => [environments.get(id) || id, url],
    )),
  });
  const linkKey = (link) => JSON.stringify([
    safeUrl(link.defaultUrl) || link.defaultUrl, link.title, link.description || '',
    Object.entries(link.envUrls || {}).sort(([a], [b]) => a.localeCompare(b)),
  ]);
  const linkIndex = new Map(result.links.map((l) => [linkKey(l), l.id]));
  for (const record of incoming.links) {
    const link = mapLink(record);
    const key = linkKey(link);
    const id = linkIndex.get(key) || unique(result.links, link.id);
    links.set(link.id, id);
    if (!linkIndex.has(key)) {
      result.links.push({ ...link, id });
      linkIndex.set(key, id);
    }
  }
  const mapNote = (note) => note.linkId ? { ...note, linkId: links.get(note.linkId) || '' } : note;
  const noteKey = (n) => JSON.stringify([n.content, n.linkId || '']);
  const known = new Set(result.notes.map(noteKey));
  for (const source of incoming.notes) {
    const note = mapNote(source);
    if (known.has(noteKey(note))) continue;
    known.add(noteKey(note));
    result.notes.push({ ...note, id: unique(result.notes, note.id) });
  }
  result.groupOrder = [...new Set([...(result.groupOrder || []), ...(incoming.groupOrder || [])])];
  result.trash ||= [];
  for (const deleted of incoming.trash || []) {
    if (result.trash.some((x) => x.id === deleted.id)) continue;
    const item = deleted.kind === 'links' ? mapLink(deleted.item) : mapNote(deleted.item);
    result.trash.push({ ...deleted, item: { ...item, id: unique(result[deleted.kind], item.id) } });
  }
  return result;
}
