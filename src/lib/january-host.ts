export function januaryPreviewHost(host: string) {
  return (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "id-preview--4e8d727f-9796-42a7-9a37-e92941913d6a.lovable.app" ||
    host.endsWith(".lovableproject.com") ||
    (host.startsWith("preview--") && host.endsWith(".lovable.app"))
  );
}
