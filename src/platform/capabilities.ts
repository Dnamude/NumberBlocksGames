/// <reference types="vite/client" />
export type DesktopQualityTier = 'ultra' | 'high' | 'balanced';
export type AtmosphereTheme = 'morning' | 'sunset' | 'starlight';

export interface DesktopBridge {
  isElectron: boolean;
  platform: string;
  toggleFullscreen(): Promise<boolean>;
  savePhotoPng(dataUrl: string, suggestedName: string): Promise<{ saved: boolean; filePath?: string }>;
  openExternal(url: string): Promise<void>;
}

declare global {
  interface Window {
    nbDesktop?: DesktopBridge;
  }
}

function hasUltraQueryFlag(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get('ultra') === '1' || params.get('desktop') === '1';
  } catch {
    return false;
  }
}

export const IS_ELECTRON_APP: boolean =
  typeof window !== 'undefined' && Boolean(window.nbDesktop?.isElectron);

export const IS_DESKTOP_EDITION: boolean =
  import.meta.env.VITE_EDITION === 'desktop' || IS_ELECTRON_APP || hasUltraQueryFlag();

export const DESKTOP_RELEASES_URL =
  'https://github.com/Dnamude/NumberBlocksGames/releases/latest';

/**
 * Inspects WebGL renderer string to detect software rasterizers (SwiftShader / llvmpipe)
 * so Desktop Ultra can gracefully step down heavy multi-pass FX on machines without GPU drivers.
 */
export function detectSoftwareRenderer(
  gl: WebGLRenderingContext | WebGL2RenderingContext
): boolean {
  try {
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
    if (!debugInfo) return false;
    const renderer = String(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || '').toLowerCase();
    return (
      renderer.includes('swiftshader') ||
      renderer.includes('llvmpipe') ||
      renderer.includes('software') ||
      renderer.includes('microsoft basic render')
    );
  } catch {
    return false;
  }
}

let softwareGpuDetected = false;

export function setSoftwareGpuDetected(detected: boolean): void {
  softwareGpuDetected = detected;
}

export function isSoftwareGpuDetected(): boolean {
  return softwareGpuDetected;
}

export function getDesktopBridge(): DesktopBridge | null {
  if (typeof window === 'undefined') return null;
  return window.nbDesktop ?? null;
}
