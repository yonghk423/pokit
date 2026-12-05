import { useColorScheme } from '@shared/lib/hooks/use-color-scheme';
import { CalendarPencilCheckbox } from '@shared/ui/calendar-pencil-checkbox/CalendarPencilCheckbox';

export function ComicCheck({ checked, size = 30, tone = 'default' }: {
  checked: boolean;
  size?: number;
  tone?: 'default' | 'destructive';
}) {
  const dark = useColorScheme() === 'dark';
  const ink = tone === 'destructive' ? (dark ? '#F1B6B2' : '#963F3A') : (dark ? '#E8E5DF' : '#282823');
  return <CalendarPencilCheckbox checked={checked} ink={ink} size={size} />;
}
