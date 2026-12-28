export type InitialWebContent = {
  content: string;
  loading: string;
};

// A navigation can finish while a streamed page is still displaying its loader.
// The owning screen bounds the wait and unmounts the WebView on timeout.
export function initialWebViewPaint({ content, loading }: InitialWebContent, message: object) {
  return `(() => {
    function checkFrame() {
      if (!document.querySelector(${JSON.stringify(content)}) ||
          document.querySelector(${JSON.stringify(loading)})) {
        requestAnimationFrame(checkFrame);
        return;
      }
      window.ReactNativeWebView.postMessage(${JSON.stringify(JSON.stringify(message))});
    }
    requestAnimationFrame(checkFrame);
  })(); true;`;
}
