import { create } from 'zustand';

/**
 * Le navigateur de la company, en direct : l'écran arrive en images JPEG, l'état en JSON.
 * Rien de tout cela n'est dans le journal : en replay, l'écran du poste montre le titre et le
 * site de la page, tels que la passerelle les a notés.
 */
export interface BrowserInfo {
  open: boolean;
  url: string | null;
  user: string | null;
  control: boolean;
  /** La page attend un fichier. */
  file?: boolean;
}
interface BrowserStore {
  companyId: string | null;
  info: BrowserInfo | null;
  /** Adresse de la dernière image, pour la fenêtre du navigateur. */
  src: string | null;
  at: number;
  /** La fenêtre du navigateur est ouverte. */
  panel: boolean;
}
export const useBrowser = create<BrowserStore>(() => ({ companyId: null, info: null, src: null, at: 0, panel: false }));

/** Dernière image décodée, pour l'écran du poste dans la scène. */
let bitmap: ImageBitmap | null = null;
export function browserFrame() {
  const s = useBrowser.getState();
  return bitmap && s.info?.open ? { bitmap, at: s.at, user: s.info.user } : null;
}

let socket: WebSocket | null = null;
let retry: ReturnType<typeof setTimeout> | null = null;
let wanted: string | null = null;
let decoding = false;

/** Suit le navigateur d'une company réelle ; `null` coupe la connexion. */
export function watchBrowser(companyId: string | null) {
  if (wanted === companyId) return;
  wanted = companyId;
  if (retry) clearTimeout(retry);
  socket?.close();
  socket = null;
  bitmap?.close();
  bitmap = null;
  const old = useBrowser.getState().src;
  if (old) URL.revokeObjectURL(old);
  useBrowser.setState({ companyId, info: null, src: null, at: 0 });
  if (companyId) open(companyId, 0);
}

function open(companyId: string, attempt: number) {
  if (wanted !== companyId) return;
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  const ws = new WebSocket(`${proto}://${location.host}/api/navigateur?company=${encodeURIComponent(companyId)}`);
  ws.binaryType = 'blob';
  socket = ws;
  ws.onmessage = (m) => {
    if (wanted !== companyId) return;
    if (typeof m.data === 'string') {
      try {
        const msg = JSON.parse(m.data) as { type: string } & BrowserInfo;
        if (msg.type === 'state') useBrowser.setState({ info: { open: msg.open, url: msg.url, user: msg.user, control: msg.control, file: msg.file } });
      } catch {
        /* message ignoré */
      }
      return;
    }
    const blob = m.data as Blob;
    const old = useBrowser.getState().src;
    useBrowser.setState({ src: URL.createObjectURL(blob), at: performance.now() });
    if (old) URL.revokeObjectURL(old);
    // Une image à la fois pour la scène : les suivantes attendent la fin du décodage.
    if (decoding) return;
    decoding = true;
    void createImageBitmap(blob)
      .then((b) => {
        bitmap?.close();
        bitmap = b;
      })
      .catch(() => undefined)
      .finally(() => {
        decoding = false;
      });
  };
  ws.onclose = (e) => {
    if (socket === ws) socket = null;
    // 1008 : pas de navigateur pour cette company (démo, archive).
    if (wanted === companyId && e.code !== 1008) retry = setTimeout(() => open(companyId, attempt + 1), Math.min(8000, 500 * 2 ** attempt));
  };
}

/** Pendant sa prise en main, Ayoub agit sur la page : coordonnées entre 0 et 1. */
export type ControlInput =
  | { type: 'click'; x: number; y: number; button?: 'left' | 'right'; count?: number }
  | { type: 'wheel'; x: number; y: number; dy: number }
  | { type: 'drag'; step: 'down' | 'move' | 'up'; x: number; y: number }
  | { type: 'key'; key: string }
  | { type: 'text'; text: string }
  | { type: 'goto'; url: string }
  | { type: 'back' };
export function sendInput(input: ControlInput) {
  if (socket?.readyState === WebSocket.OPEN && useBrowser.getState().info?.control) socket.send(JSON.stringify(input));
}
