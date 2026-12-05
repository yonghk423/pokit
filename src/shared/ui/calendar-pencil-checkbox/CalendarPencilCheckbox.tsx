import { Image } from 'expo-image';

const checkedArtwork = require('../../../../assets/control-illustrations/calendar-pencil-checked.webp');
const uncheckedArtwork = require('../../../../assets/control-illustrations/calendar-pencil-unchecked.webp');

export function CalendarPencilCheckbox({ checked, ink, size }: {
  checked: boolean;
  ink: string;
  size: number;
}) {
  return (
    <Image
      source={checked ? checkedArtwork : uncheckedArtwork}
      tintColor={ink}
      style={{ width: size, height: size }}
      contentFit="contain"
      accessible={false}
    />
  );
}
