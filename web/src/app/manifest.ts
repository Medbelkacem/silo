import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Silo — stock, espaces, livraison",
    short_name: "Silo",
    description: "Trouvez un entrepôt, stockez, livrez vos clients. Algérie.",
    start_url: "/",
    display: "standalone",
    background_color: "#FFFFFF",
    theme_color: "#0B6B4F",
    lang: "fr",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Chercher un entrepôt", url: "/search" },
      { name: "Nouvelle livraison", url: "/s/shipments/new" },
      { name: "Missions livreur", url: "/k" },
    ],
  };
}
