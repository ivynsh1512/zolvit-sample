const isDev = process.env.NODE_ENV !== "production";

export const logger = {
  warn(message: string, detail?: unknown) {
    if (isDev) {
      console.warn(message, detail);
    }
  },
  error(message: string, detail?: unknown) {
    if (isDev) {
      console.error(message, detail);
    }
  },
};
