import DocIcon from '../../components/DocIcon.jsx';
import { prettySize } from '../../utils/fileSize.js';
import { fileLabel } from './kamdhenuFile.js';

/**
 * A non-image document, shown the way a file attachment is shown everywhere
 * else: a coloured type chip, the real file name, and its size.
 *
 * This replaced a plain "Open document" link. A PDF has no thumbnail to
 * recognise it by, so the name IS the identification — and next to four image
 * thumbnails, a line of link text was the odd one out and read as an error
 * rather than a file.
 *
 * `DocIcon` is the app's existing chip (red PDF, blue DOC, green XLS…), derived
 * from the file name; reusing it means a document looks the same here as it
 * does on a task or a chat message.
 *
 * The whole card is the link. `stopPropagation` because these sit in rows that
 * navigate on click — the same reason `KamdhenuImageLink` has it.
 */
export default function KamdhenuDocFile({ url, fileName, fileSize, compact = false }) {
  if (!url) return null;

  return (
    <a
      className={`kerp-docfile ${compact ? 'kerp-docfile--compact' : ''}`}
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      title={fileName || 'Open document'}
      onClick={(e) => e.stopPropagation()}
    >
      <DocIcon fileName={fileName || ''} />
      <span className="kerp-docfile__text">
        <span className="kerp-docfile__name">{fileLabel(url, fileName)}</span>
        {/* Only when we actually know it — an invented "0 B" is worse than a
            missing line, and every document stored before the size was
            recorded has none. */}
        {fileSize > 0 && <span className="kerp-docfile__size">{prettySize(fileSize)}</span>}
      </span>
    </a>
  );
}
