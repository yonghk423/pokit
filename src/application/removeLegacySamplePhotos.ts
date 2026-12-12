import * as fs from 'expo-file-system/legacy';

const scenes = new Set(`01-rush-hour-commute
02-office-presentation
03-spilled-coffee-report
04-lunch-rooftop
05-proud-promotion
06-angry-email
07-after-work-run
08-missed-deadline
09-boxing-bag
10-basketball-shot
11-swimming-laps
12-cycling-hill
13-yoga-balance
14-tennis-serve
15-soccer-dribble
16-dance-practice
17-climbing-wall
18-jump-rope
19-rain-run
20-badminton-rally
21-couch-after-work
22-window-tea
23-laundry-day
24-home-cooking
25-lazy-morning
26-couch-nap
27-houseplant-care
28-movie-night
29-bathroom-skincare
30-cat-on-lap
31-frustrated-phone-call
32-sad-bus-stop
33-exam-results-joy
34-interview-nerves
35-breakup-evening
36-concert-happiness
37-embarrassed-spill
38-holiday-loneliness
39-birthday-surprise
40-relief-after-cry
41-spring-blossom-bicycle
42-spring-rain-puddle
43-spring-garden-planting
44-summer-beach-walk
45-summer-hill-hike
46-autumn-leaves
47-autumn-market
48-autumn-wind-commute
49-winter-snow-play
50-winter-bus-wait
extra-01
extra-02
extra-03
extra-04
extra-05
extra-06
extra-07
extra-08
extra-09
extra-10
extra-11
extra-12
extra-13
extra-14
extra-15
extra-16
extra-17
extra-18
extra-19
extra-20
extra-21
extra-22
extra-23
extra-24
extra-25
extra-26
extra-27
extra-28
extra-29
extra-30
extra-31
extra-32
extra-33
extra-34
extra-35
extra-36
extra-37
extra-38
extra-39
extra-40
extra-41
extra-42
extra-43
extra-44
extra-45
extra-46
extra-47
extra-48
extra-49
extra-50`.split('\n'));

export function isLegacySamplePhoto(name: string) {
  const match = /^(?:selected-unsplash-v[12]-|selected-ai-v1-|selected-v[12]-|photo-)([a-z0-9-]+)\.(?:webp|jpg)$/.exec(name);
  return !!match && scenes.has(match[1]);
}

export async function removeLegacySamplePhotos() {
  async function clean(folder: string, matches: (name: string) => boolean) {
    if (!(await fs.getInfoAsync(folder)).exists) return;
    const names = await fs.readDirectoryAsync(folder);
    await Promise.all(names.filter(matches).map(name => fs.deleteAsync(folder + name, { idempotent: true })));
  }
  if (fs.documentDirectory) await clean(fs.documentDirectory + 'hero-photos/', name =>
    name === 'unsplash-mock-v2-installed.json' || isLegacySamplePhoto(name));
  if (fs.cacheDirectory) await clean(fs.cacheDirectory + 'hero-previews-v1/', name =>
    isLegacySamplePhoto(name.replace(/(?:-\d+)?\.webp$/, '').split('%2F').pop() ?? ''));
}
