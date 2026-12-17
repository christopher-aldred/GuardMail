declare module 'clamdjs' {
  export interface Scanner {
    scanFile(filePath: string, timeout?: number): Promise<string>;
    scanBuffer(buffer: Buffer, timeout?: number): Promise<string>;
  }
  export function createScanner(host: string, port: number): Scanner;
  export function ping(host: string, port: number, timeout?: number): Promise<boolean>;
  const _default: { createScanner: typeof createScanner; ping: typeof ping };
  export default _default;
}
