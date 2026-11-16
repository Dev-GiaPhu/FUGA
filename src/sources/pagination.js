/** Small, bounded storefront-pagination reader. Individual catalog modules still validate prices. */
export function storefrontPageURL(baseURL, page) {
  const url = new URL(baseURL);
  if (page > 1) url.searchParams.set("page", String(page));
  return url.href;
}

export async function readStorefrontPages(baseURL, {pages=3, maxChars=1400000, timeout=8500}={}) {
  const result = [];
  for (let page=1;page<=Math.min(5,pages);page++) {
    const url = storefrontPageURL(baseURL, page);
    try {
      const response = await fetch(url, {
        signal:AbortSignal.timeout(timeout),
        headers:{Accept:"text/html"}
      });
      const type=response.headers.get("content-type")||"";
      if (!response.ok || (type && !type.includes("html"))) {
        if (page===1) throw new Error("Trang danh mục không sẵn sàng: HTTP "+response.status);
        console.warn("Trang phụ không sẵn sàng",url,response.status);
        break;
      }
      const html=(await response.text()).slice(0,maxChars);
      if (!html.trim()) {
        if (page===1) throw new Error("Trang danh mục rỗng: "+url);
        break;
      }
      // Some storefronts ignore ?page=N. Stop rather than rescanning page one.
      if (result.some(previous=>previous.html===html)) break;
      result.push({page,url,html});
    } catch(error) {
      if (page===1) throw error;
      console.warn("Không đọc được trang phụ của nguồn",url,String(error?.message||error).slice(0,120));
      break;
    }
  }
  return result;
}
