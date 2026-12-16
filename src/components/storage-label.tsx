import { useEffect, useState } from "react";
import { assetPage } from "@/lib/site-setup";
export function StorageLabel({ token, name }: { token: string; name: string }) {
  const page = assetPage(token);
  const [image, setImage] = useState<{ url: string; src: string } | null>(null);
  useEffect(() => {
    let stop = false;
    if (page)
      void import("qrcode")
        .then((q) => q.toDataURL(page, { width: 480, margin: 4, errorCorrectionLevel: "M" }))
        .then((src) => {
          if (!stop) setImage({ url: page, src });
        })
        .catch(() => {
          if (!stop) setImage(null);
        });
    return () => {
      stop = true;
    };
  }, [page]);
  if (!page) return null;
  return (
    <div className="flex flex-wrap items-center gap-4">
      {image?.url === page && (
        <a
          href={image.src}
          download={"Haccora-" + token + ".png"}
          className="text-center font-medium underline"
        >
          <img width="144" height="144" src={image.src} alt={"Storage label for " + name} />
          Save QR label
        </a>
      )}
      <a className="text-primary underline" target="_blank" rel="noopener noreferrer" href={page}>
        Check asset in Haccora ↗
      </a>
    </div>
  );
}
