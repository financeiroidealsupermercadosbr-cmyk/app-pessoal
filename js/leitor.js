// Leitura de código de barras pela câmera.
// Usa o leitor do próprio navegador (Chrome no Android); sem ele (iPhone), carrega o zxing.
const ZXING = 'https://cdn.jsdelivr.net/npm/@zxing/browser@0.2.1/umd/zxing-browser.min.js';
const FORMATOS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];

let carregando = null;
function carregarZxing() {
  carregando ||= new Promise((certo, errado) => {
    if (window.ZXingBrowser) { certo(); return; }
    const s = document.createElement('script');
    s.src = ZXING;
    s.crossOrigin = 'anonymous';
    s.onload = certo;
    s.onerror = () => { carregando = null; s.remove(); errado(new Error('rede')); };
    document.head.append(s);
  });
  return carregando;
}

async function temLeitorNativo() {
  if (!('BarcodeDetector' in window)) return false;
  try { return (await window.BarcodeDetector.getSupportedFormats()).includes('ean_13'); } catch { return false; }
}

/** Liga a câmera no <video> e chama achou(codigo) uma vez. Devolve a função que desliga. */
export function lerCamera(video, achou, falhou) {
  let parado = false;
  let fluxo = null;
  let controles = null;
  let espera = 0;
  const parar = () => {
    parado = true;
    clearTimeout(espera);
    controles?.stop();
    fluxo?.getTracks().forEach((t) => t.stop());
  };
  const entregar = (codigo) => {
    if (parado || !/^\d{6,14}$/.test(codigo)) return;
    parar();
    achou(codigo);
  };

  (async () => {
    fluxo = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
    if (parado) { fluxo.getTracks().forEach((t) => t.stop()); return; }
    video.srcObject = fluxo;
    await video.play();
    if (await temLeitorNativo()) {
      const detector = new window.BarcodeDetector({ formats: FORMATOS });
      const olhar = async () => {
        if (parado) return;
        try { for (const c of await detector.detect(video)) entregar(c.rawValue); } catch {}
        espera = setTimeout(olhar, 200);
      };
      olhar();
    } else {
      await carregarZxing();
      if (parado) return;
      const leitor = new window.ZXingBrowser.BrowserMultiFormatOneDReader();
      controles = await leitor.decodeFromVideoElement(video, (r) => { if (r) entregar(r.getText()); });
      if (parado) controles.stop();
    }
  })().catch(() => { if (!parado) falhou(); });

  return parar;
}
