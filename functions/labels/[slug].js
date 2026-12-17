export async function onRequest(context) {
  const url = new URL(context.request.url);
  url.pathname = "/label";
  return context.env.ASSETS.fetch(url);
}
