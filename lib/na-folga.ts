/** Roda depois da abertura da página, quando o navegador tiver folga. */
export function naFolga(fazer: () => void) {
  // o Safari não tem requestIdleCallback
  const agendar = () => (window.requestIdleCallback ? window.requestIdleCallback(fazer, { timeout: 5000 }) : setTimeout(fazer, 1500));
  if (document.readyState === "complete") agendar();
  else window.addEventListener("load", agendar, { once: true });
}
