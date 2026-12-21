export function asset(path: string): string {
  return path;
}

export function resolve(route: string, params?: Record<string, string>): string {
  return params ? route.replace('[slug]', params.slug ?? '') : route;
}
