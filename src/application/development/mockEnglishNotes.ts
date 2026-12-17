import { Image } from 'react-native';
import { readIndependentNotes, saveIndependentNotes, type CalendarNote } from '@pages/day-plan/model/calendarNotes';
import { localStorageClient } from '@shared/lib/storage/localStorageClient';

const marker = 'pokit:mock-english-independent-notes-v3';

function englishLinks() {
  const thumbs = [
    require('../../../assets/pro-photo-calendars/daylight-cassette-thumb.webp'),
    require('../../../assets/pro-photo-calendars/jet-black-still-life-thumb.webp'),
    require('../../../assets/pro-photo-calendars/kissing-shadows-thumb.webp'),
    require('../../../assets/pro-photo-calendars/lemon-slice-thumb.webp'),
    require('../../../assets/pro-photo-calendars/mint-sneakers-thumb.webp'),
    require('../../../assets/pro-photo-calendars/scarlet-red-thumb.webp'),
    require('../../../assets/pro-photo-calendars/sunshine-yellow-thumb.webp'),
  ];
  const samples = [
    ['Cassette Tapes and Analog Music', 'A weekend playlist for an old tape player.'],
    ['A Guide to Still Life Photography', 'How to use natural light against a dark backdrop.'],
    ['Light and Shadow', 'Small city scenes shaped by the afternoon sun.'],
    ['Lemon Drinks to Make at Home', 'Three refreshing recipes for a warm afternoon.'],
    ['The Best Routes for a Walk', 'Easy neighborhood walks for a quiet morning.'],
    ['A Photo Diary in Color', 'Pick one color each day and capture it in a photo.'],
    ['A Studio Painted Yellow', 'Small ways to brighten up your workspace.'],
  ];
  return Array.from({ length: 30 }, (_, index) => {
    const [title, description] = samples[index % samples.length];
    return {
      url: 'https://example.com/story/' + (index + 1),
      memo: index % 4 === 2 ? 'Read again this weekend' : '',
      preview: {
        title: String(index + 1).padStart(2, '0') + ' · ' + title,
        description,
        image: Image.resolveAssetSource(thumbs[index % thumbs.length])?.uri,
      },
    };
  });
}

export function seedEnglishNotes(date: string) {
  const linksMarker = 'pokit:mock-english-links-v1';
  if (!localStorageClient.getItemRaw(linksMarker)) {
    const existing = readIndependentNotes();
    const id = 'mock-note:links';
    if (!existing.some(note => note.id === id)) {
      const updatedAt = new Date(date + 'T12:00:00').getTime();
      saveIndependentNotes([...existing, { id, text: 'Reading list', updatedAt, links: englishLinks() }]);
    }
    localStorageClient.setItemRaw(linksMarker, 'seeded');
  }
  if (localStorageClient.getItemRaw(marker)) return;
  const updatedAt = new Date(date + 'T12:00:00').getTime();
  const samples: CalendarNote[] = [
    {
      id: 'mock-note:picnic', updatedAt: updatedAt + 1000,
      text: 'A picnic by the river\n\nMeet June by the old footbridge at noon. Bring the blue blanket and sandwiches from Juniper. Pick a spot on the sunny side of the river where we can watch the rowers go by.\n\nJune is bringing her camera. I want one photo of the blanket before we unpack, and one of whatever is left after lunch. If the grass is wet, use the benches by the market and pour tea from the thermos.',
      todos: [
        { id: 'picnic-blanket', text: 'Pack the blue picnic blanket', completed: true },
        { id: 'picnic-peaches', text: 'Pick up peaches at the market', completed: true },
        { id: 'picnic-map', text: 'Send June the meeting spot', completed: false },
        { id: 'picnic-sandwiches', text: 'Pick up two sandwiches at Juniper', completed: false },
        { id: 'picnic-tea', text: 'Fill the thermos with ginger tea', completed: true },
        { id: 'picnic-napkins', text: 'Pack napkins and two enamel mugs', completed: false },
        { id: 'picnic-weather', text: 'Check the wind before heading out', completed: true },
        { id: 'picnic-photo', text: 'Take one photo from the bridge', completed: false },
      ],
    },
    {
      id: 'mock-note:birthday', updatedAt,
      text: 'A birthday dinner for Mia\n\nPick up the lemon cake from Alder Bakery at 4. Ask for the candles in a separate bag so they don’t slide into the frosting.\n\nJune has the window table for Sunday. I’m bringing the book from Maple Books and a card with our old photo booth picture tucked inside.',
      todos: [
        { id: 'birthday-table', text: 'Confirm the window table for six', completed: true },
        { id: 'birthday-book', text: 'Pick up the book at Maple Books', completed: false },
        { id: 'birthday-cake', text: 'Collect the cake and six candles', completed: false },
        { id: 'birthday-match', text: 'Check if the bakery has a box for the candles', completed: true },
        { id: 'birthday-menu', text: 'Ask June to send the dinner menu', completed: true },
        { id: 'birthday-card', text: 'Slip the photo into Mia’s card', completed: false },
      ],
    },
    {
      id: 'mock-note:footbridge', updatedAt: updatedAt - 1000,
      text: 'Saturday photo walk\n\nMeet June at the old footbridge at 10. Follow the river toward the market. Look for puddles that catch the shop lights and take one photo from the middle of the bridge.\n\nTry one frame from the middle of the bridge and another from the steps down to the water.\n\nIf it rains hard, take the window seats at Juniper and try photographing the reflections from inside. Pick two frames to print on Sunday, one each for June and me.',
      todos: [
        { id: 'walk-camera', text: 'Charge the spare camera battery', completed: true },
        { id: 'walk-route', text: 'Send June the meeting spot', completed: true },
        { id: 'walk-lens', text: 'Clean the 35 mm lens', completed: true },
        { id: 'walk-market', text: 'Mark the covered market entrance', completed: false },
        { id: 'walk-print', text: 'Choose two frames to print on Sunday', completed: false },
        { id: 'walk-thermos', text: 'Fill the small thermos', completed: false },
      ],
    },
    {
      id: 'mock-note:sketchbook', updatedAt: updatedAt - 2000,
      text: 'The last pages of my sketchbook\n\nThere are three pages left. One for the coffee cup at Juniper, one for the wet pavement outside Maple Books, and one for whatever I notice on the way home. Leave some white space around each drawing.\n\nUse the soft pencil for the cup and a thin blue-gray wash for the pavement. When the pages are dry, scan them by the window and write the date under each sketch. I want to remember where I was sitting when I drew them.',
      todos: [
        { id: 'sketch-cup', text: 'Sketch the cup at Juniper', completed: true },
        { id: 'sketch-pavement', text: 'Try a gray wash for the pavement', completed: false },
        { id: 'sketch-pencil', text: 'Sharpen the soft graphite pencil', completed: true },
        { id: 'sketch-swatch', text: 'Test a blue-gray wash on scrap paper', completed: true },
        { id: 'sketch-scan', text: 'Scan the three finished pages', completed: false },
        { id: 'sketch-caption', text: 'Add the dates in pencil', completed: false },
      ],
    },
  ];
  const existing = readIndependentNotes();
  const sampleIds = new Set(samples.map(note => note.id));
  const notes = samples.map(sample => {
    const saved = existing.find(note => note.id === sample.id);
    if (!saved) return sample;
    const todos = new Map(saved.todos?.map(todo => [todo.id, todo]));
    for (const todo of sample.todos ?? []) {
      if (!todos.has(todo.id)) todos.set(todo.id, todo);
    }
    return { ...saved, text: sample.text, todos: [...todos.values()] };
  });
  saveIndependentNotes([...notes, ...existing.filter(note => !sampleIds.has(note.id))]);
  localStorageClient.setItemRaw(marker, 'seeded');
}
