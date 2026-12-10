"use client";
import { ApiError, API_BASE } from "@/lib/api/client";

/** Resize in the browser (max 1600 px, JPEG ~0.82) so photos stay light on mobile data, then upload. */
export async function uploadPhoto(file: File): Promise<string> {
  const blob = await resize(file, 1600, 0.82);
  const form = new FormData();
  form.append("file", blob, "photo.jpg");
  const res = await fetch(`${API_BASE}/media`, { method: "POST", body: form, credentials: "include" });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data?.code ?? "error", data?.message ?? res.statusText);
  return data.url as string;
}

async function resize(file: File, max: number, quality: number): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new ApiError(415, "bad_content", "Image illisible");
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise((ok, ko) => canvas.toBlob((b) => (b ? ok(b) : ko(new Error("encode"))), "image/jpeg", quality));
}
