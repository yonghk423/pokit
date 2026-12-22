// Stray marks from adjacent drawings sit outside these bounds in both icon sets.
// Insets are percentages of the original square, shared by native and WebView text.
export const noteIllustrationInsets = new Map<string, [top: number, bottom: number]>([
  ['left', [0, 10]],
  ['right', [0, 10]],
  ['down', [14, 14]],
  ['scale', [10, 0]],
  ['timer', [7, 0]],
]);

// Keep the original line box and touch target. The three widest drawings need
// 6px of space on each side of their 96px canvas.
const paddedScale = 0.875;
export const noteColorStyles = new Map<string, { scale?: number; saturation?: number }>([
  ['color:routine:tea', { scale: paddedScale }],
  ['color:routine:breakfast', { saturation: 0.88 }],
  ['color:routine:salad', { saturation: 0.88 }],
  ['color:routine:fruit', { saturation: 0.6 }],
  ['color:routine:baking', { scale: paddedScale, saturation: 0.82 }],
  ['color:routine:lunchbox', { scale: paddedScale, saturation: 0.82 }],
  ['color:routine:sandwich', { saturation: 0.72 }],
  ['color:routine:toast', { saturation: 0.72 }],
  ['color:routine:croissant', { saturation: 0.6 }],
  ['color:routine:pancakes', { saturation: 0.68 }],
  ['color:routine:juice-glass', { saturation: 0.65 }],
  ['color:routine:pizza-slice', { saturation: 0.76 }],
  ['color:routine:hamburger', { saturation: 0.68 }],
  ['color:routine:hot-dog', { saturation: 0.62 }],
  ['color:routine:taco', { saturation: 0.62 }],
  ['color:routine:sushi', { saturation: 0.85 }],
  ['color:routine:spaghetti', { saturation: 0.76 }],
  ['color:routine:steak', { saturation: 0.82 }],
  ['color:routine:fried-chicken', { saturation: 0.65 }],
  ['color:routine:tteokbokki', { saturation: 0.72 }],
  ['color:routine:kimchi-stew', { saturation: 0.82 }],
  ['color:routine:donut', { saturation: 0.85 }],
  ['color:routine:cake-slice', { saturation: 0.8 }],
  ['color:routine:cookie', { saturation: 0.68 }],
]);
