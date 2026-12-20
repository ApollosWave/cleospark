export const gotoCalls: string[] = [];

export function goto(url: string): Promise<void> {
  gotoCalls.push(url);
  return Promise.resolve();
}
