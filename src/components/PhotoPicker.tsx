"use client";
import { useRef } from "react";

// Two clear buttons: take a photo with the camera, or upload photos from the phone's gallery.
export default function PhotoPicker({
  onFiles,
  multiple = true,
}: {
  onFiles: (files: File[]) => void;
  multiple?: boolean;
}) {
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);

  function handle(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length) onFiles(files);
  }

  return (
    <div className="grid grid-cols-2 gap-2">
      <button type="button" className="btn-outline" onClick={() => camera.current?.click()}>
        Take a photo
      </button>
      <button type="button" className="btn-outline" onClick={() => gallery.current?.click()}>
        {multiple ? "Upload photos" : "Upload a photo"}
      </button>
      <input ref={camera} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} onChange={handle} />
      <input ref={gallery} type="file" accept="image/*" multiple={multiple} className="sr-only" tabIndex={-1} onChange={handle} />
    </div>
  );
}
