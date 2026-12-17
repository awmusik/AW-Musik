export async function onRequest(context) {
  const url = new URL(context.request.url);
  url.pathname = "/label.htm";
  return context.next({ request: new Request(url, context.request) });
}
