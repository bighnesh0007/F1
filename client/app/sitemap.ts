import type { MetadataRoute } from "next";

const BASE = "https://f1.bighnesh.space";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date().toISOString();
  return [
    { url: BASE, lastModified: now, changeFrequency: "daily", priority: 1 },
    { url: `${BASE}/live`, lastModified: now, changeFrequency: "always", priority: 0.9 },
    { url: `${BASE}/schedule`, lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    { url: `${BASE}/standings`, lastModified: now, changeFrequency: "weekly", priority: 0.8 },
    { url: `${BASE}/stats`, lastModified: now, changeFrequency: "monthly", priority: 0.7 },
    { url: `${BASE}/replay`, lastModified: now, changeFrequency: "weekly", priority: 0.7 },
    { url: `${BASE}/car`, lastModified: now, changeFrequency: "monthly", priority: 0.6 },
    { url: `${BASE}/news`, lastModified: now, changeFrequency: "hourly", priority: 0.7 },
    { url: `${BASE}/play`, lastModified: now, changeFrequency: "weekly", priority: 0.6 },
  ];
}
