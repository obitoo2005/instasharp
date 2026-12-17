import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { ShieldCheck, Upload } from 'lucide-react';
import { MAX_FILE_BYTES, SUPPORTED_EXTENSIONS, SUPPORTED_MIME } from '../lib/constants';
import { formatBytes } from '../lib/format';

export function validateVideoFile(file: File): string | null {
  const ext = file.name.toLowerCase().split('.').pop() ?? '';
  const looksLikeVideo = (file.type && file.type.startsWith('video/')) || SUPPORTED_EXTENSIONS.includes(ext);
  if (!looksLikeVideo) {
    return `“${file.name}” doesn’t look like a supported video. Try MP4, MOV, WebM, MKV or AVI.`;
  }
  if (file.size === 0) {
    return `“${file.name}” is empty (0 bytes). Choose a video that has finished recording or exporting.`;
  }
  if (file.size > MAX_FILE_BYTES) {
    return `“${file.name}” is ${formatBytes(file.size)}. Videos above ${formatBytes(MAX_FILE_BYTES)} cannot fit in the on-device engine’s memory — trim or compress it first.`;
  }
  return null;
}

const FORMAT_CHIPS = ['MP4', 'MOV', 'WebM', 'MKV', 'AVI', '3GP', 'MTS'];

export function Dropzone({
  onFile,
  onReject,
  onNotice,
}: {
  onFile: (file: File) => void;
  onReject: (message: string) => void;
  onNotice?: (message: string) => void;
}) {
  const [dragging, setDragging] = useState(false);
  const depth = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);

  const accept = (file: File) => {
    const error = validateVideoFile(file);
    if (error) {
      onReject(error);
      return;
    }
    onFile(file);
  };

  const handleFiles = (list: FileList | null) => {
    if (!list || list.length === 0) return;
    if (list.length > 1 && onNotice) {
      onNotice('Batch processing isn’t available yet — the first video was added.');
    }
    const first = list[0];
    if (first) accept(first);
  };

  const onDragEnter = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    depth.current += 1;
    setDragging(true);
  };

  const onDragOver = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
  };

  const onDragLeave = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    depth.current = Math.max(0, depth.current - 1);
    if (depth.current === 0) setDragging(false);
  };

  const onDrop = (event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    depth.current = 0;
    setDragging(false);
    handleFiles(event.dataTransfer?.files ?? null);
  };

  const onChange = (event: ChangeEvent<HTMLInputElement>) => {
    handleFiles(event.target.files);
    event.target.value = '';
  };

  return (
    <label
      className={`dropzone${dragging ? ' is-dragging' : ''}`}
      onDragEnter={onDragEnter}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <input
        ref={inputRef}
        type="file"
        accept={SUPPORTED_MIME}
        onChange={onChange}
        aria-label="Choose a video file to work on locally"
      />
      <div className="dropzone__icon" aria-hidden="true">
        <Upload size={24} />
      </div>
      <h2>
        Drop a video here, or <span className="gold">browse</span>
      </h2>
      <p>
        Your file is decoded and measured on this device. Nothing is uploaded to a server, and the original is
        never modified.
      </p>
      <div className="dropzone__formats" aria-hidden="true">
        {FORMAT_CHIPS.map((format) => (
          <span key={format} className="chip chip--muted">
            {format}
          </span>
        ))}
      </div>
      <div className="dropzone__foot">
        <ShieldCheck size={13} aria-hidden="true" /> Local only · files over {formatBytes(MAX_FILE_BYTES)} are
        rejected before loading
      </div>
    </label>
  );
}
