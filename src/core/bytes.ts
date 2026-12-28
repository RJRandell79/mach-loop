/** Read a file that came with the game. In the single-file build it is part of the page, where fetch may not be allowed. */
export async function readBytes(url: string): Promise<Uint8Array<ArrayBuffer>> {
  if (url.startsWith('data:')) return Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0));
  const reply = await fetch(url);
  if (!reply.ok) throw new Error(`Couldn't load ${url} (${reply.status})`);
  return new Uint8Array(await reply.arrayBuffer());
}
