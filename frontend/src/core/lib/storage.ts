const hasWindow = typeof window !== 'undefined';

export const storage = {
  async getItem(key: string): Promise<string | null> {
    if (!hasWindow) return null;
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  async setItem(key: string, value: string): Promise<void> {
    if (!hasWindow) return;
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // storage may be unavailable (private mode, quota)
    }
  },
  async removeItem(key: string): Promise<void> {
    if (!hasWindow) return;
    try {
      window.localStorage.removeItem(key);
    } catch {
      // ignore
    }
  },
};
