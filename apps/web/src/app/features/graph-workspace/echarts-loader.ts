/** Lazy-load ECharts UMD (avoids esbuild ESM resolution issues with deep imports). */

export type EChartsGlobal = typeof import('echarts');

type EChartsHost = {
  echarts?: EChartsGlobal;
};

let loading: Promise<EChartsGlobal> | null = null;

function injectScript(src: string): Promise<void> {
  const existing = document.querySelector<HTMLScriptElement>(`script[data-echarts-src="${src}"]`);
  if (existing) {
    if (existing.dataset['loaded'] === '1') {
      return Promise.resolve();
    }
    return new Promise((resolve, reject) => {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error(`Failed to load ${src}`)), {
        once: true,
      });
    });
  }

  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.dataset['echartsSrc'] = src;
    script.onload = () => {
      script.dataset['loaded'] = '1';
      resolve();
    };
    script.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.head.appendChild(script);
  });
}

export function loadEcharts(): Promise<EChartsGlobal> {
  if (!loading) {
    loading = (async () => {
      await injectScript('/vendor/echarts.min.js');
      const api = (globalThis as unknown as EChartsHost).echarts;
      if (!api) {
        throw new Error('ECharts global is missing after script load');
      }
      return api;
    })().catch((err) => {
      loading = null;
      throw err;
    });
  }
  return loading;
}
