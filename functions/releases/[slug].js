export async function onRequest(context) {
  const url = new URL(context.request.url);
  url.pathname = "/release";
  return context.env.ASSETS.fetch(url);
}
