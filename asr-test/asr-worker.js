/* Word Trainer voice input test: Whisper in the browser (transformers.js from jsDelivr), runs in a module worker.
   Not bundled into the repo: GitHub push protection flags a string inside the minified library as an API key. */
import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2/dist/transformers.min.js';
env.allowLocalModels = false;
env.useBrowserCache = true;
env.backends.onnx.wasm.numThreads = 1;
let asr = null, loading = null;
function load(model) {
  if (!loading) loading = pipeline('automatic-speech-recognition', model, {
    device: 'wasm',
    dtype: { encoder_model: 'q8', decoder_model_merged: 'q8' },
    progress_callback: (p) => self.postMessage({ type: 'progress', p })
  }).then((a) => { asr = a; self.postMessage({ type: 'ready' }); return a; },
          (e) => { loading = null; self.postMessage({ type: 'error', error: String(e && e.message || e) }); });
  return loading;
}
self.onmessage = async (e) => {
  const m = e.data;
  try {
    if (m.type === 'load') await load(m.model);
    else if (m.type === 'run') {
      await load(m.model);
      const t0 = performance.now();
      const opt = m.lang ? { language: m.lang, task: 'transcribe' } : {};
      const out = await asr(m.audio, opt);
      self.postMessage({ type: 'result', text: (out && out.text || '').trim(), ms: Math.round(performance.now() - t0) });
    }
  } catch (err) { self.postMessage({ type: 'error', error: String(err && err.message || err) }); }
};
