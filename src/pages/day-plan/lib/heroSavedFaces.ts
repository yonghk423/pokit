import AsyncStorage from '@react-native-async-storage/async-storage';
import * as fs from 'expo-file-system/legacy';
export type HeroSavedFace = { id: string; uri: string };
const key = 'pokit:hero-saved-faces:v1';
// Cleanup only. Settings can still delete files saved by earlier versions.
async function loadHeroSavedFaces(): Promise<HeroSavedFace[]> {
  const raw = await AsyncStorage.getItem(key);
  if (!raw) return [];
  try {
    const values: HeroSavedFace[] = JSON.parse(raw);
    if (!Array.isArray(values)) return [];
    const valid = values.filter(value => typeof value?.id === 'string' && typeof value?.uri === 'string' && value.uri.startsWith(`${fs.documentDirectory}hero-faces/`));
    const files = await Promise.all(valid.map(value => fs.getInfoAsync(value.uri)));
    return valid.filter((_, index) => files[index].exists);
  } catch { return []; }
}
export async function deleteHeroFace(id: string): Promise<HeroSavedFace[]> {
  const faces = await loadHeroSavedFaces();
  const remaining = faces.filter(face => face.id !== id);
  await AsyncStorage.setItem(key, JSON.stringify(remaining));
  const removed = faces.find(face => face.id === id);
  if (removed) await fs.deleteAsync(removed.uri, { idempotent: true });
  return remaining;
}
