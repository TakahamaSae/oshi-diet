import { useEffect } from "react";

type PageMetaInput = {
  title: string;
  description: string;
  path: string;
  noindex?: boolean;
  imagePath?: string;
};

const SITE_NAME = "推し活ダイエット";
const DEFAULT_SITE_URL = "https://oshi-diet.app";

function setMetaTag(attribute: "name" | "property", key: string, value: string) {
  let element = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`);
  if (!element) {
    element = document.createElement("meta");
    element.setAttribute(attribute, key);
    document.head.appendChild(element);
  }
  element.setAttribute("content", value);
}

export function usePageMeta({ title, description, path, noindex = false, imagePath = "/ogp.png" }: PageMetaInput) {
  useEffect(() => {
    if (typeof document === "undefined") return;

    const baseUrl = import.meta.env.VITE_SITE_URL ?? (typeof window !== "undefined" ? window.location.origin : DEFAULT_SITE_URL);
    const canonicalUrl = new URL(path, baseUrl).toString();
    const ogImageUrl = new URL(imagePath, baseUrl).toString();

    document.title = `${title} | ${SITE_NAME}`;
    setMetaTag("name", "description", description);
    setMetaTag("name", "robots", noindex ? "noindex, nofollow" : "index, follow");
    setMetaTag("property", "og:title", `${title} | ${SITE_NAME}`);
    setMetaTag("property", "og:description", description);
    setMetaTag("property", "og:type", "website");
    setMetaTag("property", "og:url", canonicalUrl);
    setMetaTag("property", "og:image", ogImageUrl);
    setMetaTag("name", "twitter:card", "summary_large_image");
    setMetaTag("name", "twitter:title", `${title} | ${SITE_NAME}`);
    setMetaTag("name", "twitter:description", description);
    setMetaTag("name", "twitter:image", ogImageUrl);

    let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonical) {
      canonical = document.createElement("link");
      canonical.rel = "canonical";
      document.head.appendChild(canonical);
    }
    canonical.href = canonicalUrl;
  }, [description, imagePath, noindex, path, title]);
}
