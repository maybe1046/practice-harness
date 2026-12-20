export async function fetchMeta(): Promise<unknown> {
  const response = await fetch("https://api.hyperliquid.xyz/info");
  return response.json();
}
