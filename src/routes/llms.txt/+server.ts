import { buildLlmsIndex } from '../llms-content.js';

export const prerender = true;

export function GET(): Response {
  return new Response(buildLlmsIndex(), {
    headers: { 'content-type': 'text/plain; charset=utf-8' }
  });
}
