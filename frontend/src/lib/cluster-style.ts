export const CLUSTER_STYLES = [
  { id: 'pin', label: '地图图钉' },
  { id: 'stack', label: '叠片' },
  { id: 'hex', label: '六角' },
  { id: 'round', label: '圆章' },
] as const;

export type ClusterStyle = typeof CLUSTER_STYLES[number]['id'];
const storageKey = 'fp_cluster_style';

export function readClusterStyle(): ClusterStyle {
  try {
    const saved = localStorage.getItem(storageKey);
    return CLUSTER_STYLES.find(style => style.id === saved)?.id ?? 'pin';
  } catch {
    return 'pin';
  }
}

export function saveClusterStyle(style: ClusterStyle) {
  try { localStorage.setItem(storageKey, style); } catch { /* preference is optional */ }
}
