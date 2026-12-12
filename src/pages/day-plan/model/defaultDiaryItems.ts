export const legacyDiaryStyleKeys = {
  camera: 'yourday:diary-camera-style',
  trash: 'yourday:diary-trash-bin-style',
  clip: 'yourday:diary-clip',
} as const;

export const defaultDiaryItemIds = {
  camera: 'handdrawn-camera-mini-evo',
  mark: 'handdrawn-clip-rose-pink-bookmark',
  trash: 'handdrawn-trash-mesh',
} as const;

const bundledImages = new Map<string, { image: number; filled?: number }>([
  [defaultDiaryItemIds.camera, { image: require('../../../../assets/default-diary-items/camera-mini-evo.webp') }],
  [defaultDiaryItemIds.mark, { image: require('../../../../assets/default-diary-items/rose-pink-bookmark.webp') }],
  [defaultDiaryItemIds.trash, {
    image: require('../../../../assets/default-diary-items/trash-mesh.webp'),
    filled: require('../../../../assets/default-diary-items/trash-mesh-filled.webp'),
  }],
]);

export function bundledDiaryImage(id: string, role: 'image' | 'filled' = 'image') {
  return bundledImages.get(id)?.[role];
}
