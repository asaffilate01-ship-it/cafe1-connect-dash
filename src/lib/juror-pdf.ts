import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import worker from "pdfjs-dist/build/pdf.worker.min.mjs?url";

export async function idsFromPdf(file: File) {
  GlobalWorkerOptions.workerSrc = worker;
  const task = getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    useSystemFonts: false,
    stopAtErrors: true,
  });
  try {
    const pdf = await task.promise;
    if (pdf.numPages > 12)
      throw Error("Split the list into batches of up to 12 pages.");
    const ids: string[] = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      const content = await page.getTextContent();
      const lines: string[] = [];
      let line = "";
      for (const item of content.items) {
        if (!("str" in item)) continue;
        line += item.str;
        if (item.hasEOL) {
          if (line.trim()) lines.push(line.trim());
          line = "";
        }
      }
      if (line.trim()) lines.push(line.trim());
      if (
        !/^juror id$/i.test(lines.shift() ?? "") ||
        !lines.length ||
        lines.some((s) => !/^[A-Za-z0-9-]{3,40}$/.test(s))
      )
        throw Error(
          "Use a text PDF with a Juror ID heading on each page and one ID per line, or provide Excel.",
        );
      ids.push(...lines);
      if (ids.length > 500)
        throw Error("Split the list into batches of 500 or fewer IDs.");
    }
    return ids;
  } finally {
    await task.destroy();
  }
}
