// Only compare the server-rendered deployment marker. Never execute fetched HTML.
export function villageDeploymentCheck(viewId: string, requestId: string) {
  const packet = JSON.stringify({
    type: 'daylight.notes.refresh.v1', viewId, requestId, payload: {},
  });
  return `(() => {
    // Next removes the HTML marker during hydration, but retains versioned scripts.
    const asset = document.querySelector('script[src*="/_next/static/"][src*="dpl="]');
    const current = document.documentElement.getAttribute('data-dpl-id')
      || (asset && new URL(asset.src).searchParams.get('dpl'));
    const idle = () => !Array.from(document.querySelectorAll('input:not([type="checkbox"])')).some(input => input.value || input === document.activeElement)
      && !document.querySelector(
      'textarea, input:checked, [contenteditable="true"], main[aria-busy="true"], dialog[open]'
    );
    if (!current || !idle()) return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const cancel = () => controller.abort();
    const events = ['pointerdown', 'input', 'keydown'];
    events.forEach(event => document.addEventListener(event, cancel, true));
    fetch(location.href, {
      cache: 'no-store', credentials: 'omit', redirect: 'error', signal: controller.signal
    }).then(response => response.ok ? response.text() : '').then(html => {
      const latest = html.match(/<html[^>]* data-dpl-id="(dpl_[a-zA-Z0-9_-]+)"/i)?.[1];
      if (latest && latest !== current && !controller.signal.aborted && idle()) {
        window.ReactNativeWebView.postMessage(${JSON.stringify(packet)});
      }
    }).catch(() => {}).finally(() => {
      clearTimeout(timer);
      events.forEach(event => document.removeEventListener(event, cancel, true));
    });
  })(); true;`;
}
