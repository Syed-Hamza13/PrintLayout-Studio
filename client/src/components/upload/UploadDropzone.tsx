import { useCallback } from 'react';
import { useDropzone, type FileRejection } from 'react-dropzone';
import { FileUp, Loader2, ShieldCheck, Upload } from 'lucide-react';
import { Button } from '../common/ui';

interface Props {
  onFile: (file: File) => void;
  onRejected: (message: string) => void;
  busy: boolean;
  maxUploadMb: number;
}

export function UploadDropzone({ onFile, onRejected, busy, maxUploadMb }: Props) {
  const onDrop = useCallback(
    (accepted: File[], rejected: FileRejection[]) => {
      if (accepted[0]) {
        onFile(accepted[0]);
        return;
      }
      const problem = rejected[0];
      if (problem) {
        const tooBig = problem.errors.some((error) => error.code === 'file-too-large');
        onRejected(
          tooBig ? `That PDF is bigger than the ${maxUploadMb} MB limit.` : 'Only PDF files can be opened here.',
        );
      }
    },
    [maxUploadMb, onFile, onRejected],
  );

  const { getRootProps, getInputProps, isDragActive, open } = useDropzone({
    onDrop,
    multiple: false,
    noClick: true,
    accept: { 'application/pdf': ['.pdf'] },
    maxSize: maxUploadMb * 1024 * 1024,
  });

  return (
    <div
      {...getRootProps()}
      className={`rounded-xl border-2 border-dashed p-6 text-center transition ${
        isDragActive ? 'border-brand-500 bg-brand-50' : 'border-ink-200 bg-white'
      }`}
    >
      <input {...getInputProps()} />
      <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-brand-50 text-brand-600">
        {busy ? <Loader2 size={20} className="animate-spin" /> : <FileUp size={20} />}
      </span>
      <h2 className="mt-3 text-base font-semibold text-ink-900">Drop a PDF here</h2>
      <p className="mx-auto mt-1 max-w-sm text-sm text-ink-500">
        Or choose the file yourself. The document stays on this computer — nothing is uploaded to the internet.
      </p>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        <Button variant="primary" onClick={open} disabled={busy}>
          <Upload size={15} />
          {busy ? 'Reading PDF…' : 'Choose PDF file'}
        </Button>
        <span className="inline-flex items-center gap-1 text-xs text-ink-500">
          <ShieldCheck size={14} className="text-emerald-600" />
          PDF only · up to {maxUploadMb} MB
        </span>
      </div>
      <p className="mt-3 text-xs text-ink-400">
        Tip: the whole drop area is clickable, so you can also drag a file onto this box.
      </p>
    </div>
  );
}
