import { removeLegacySamplePhotos } from '../removeLegacySamplePhotos';
import * as fs from 'expo-file-system/legacy';

jest.mock('expo-file-system/legacy', () => ({
  documentDirectory: 'docs/', cacheDirectory: 'cache/', getInfoAsync: jest.fn(),
  readDirectoryAsync: jest.fn(), deleteAsync: jest.fn(),
}));

it('removes only known fixture files and their previews', async () => {
  jest.mocked(fs.getInfoAsync).mockResolvedValue({ exists: true } as never);
  jest.mocked(fs.readDirectoryAsync).mockImplementation(async folder => folder.startsWith('docs/')
    ? ['selected-unsplash-v2-extra-02.webp', 'photo-1234567890-personal.webp']
    : ['selected-unsplash-v2-extra-02.webp.webp', 'photo-1234567890-personal.webp.webp']);
  await removeLegacySamplePhotos();
  expect(jest.mocked(fs.deleteAsync).mock.calls.map(([uri]) => uri)).toEqual([
    'docs/hero-photos/selected-unsplash-v2-extra-02.webp',
    'cache/hero-previews-v1/selected-unsplash-v2-extra-02.webp.webp',
  ]);
});
