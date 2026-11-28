import { Copy, Download } from 'lucide-react';
import { Button } from '../../../../components/ui/Button';
import { useAppDispatch } from '../../../../app/hooks';
import { showToast } from '../../../../app/uiSlice';

interface RecoveryCodesProps {
  codes:  string[];
  onDone: () => void;
}

const FILE_NAME = 'potatoaihub-recovery-codes.txt';

/**
 * Freshly issued recovery codes (contract phase3.md §1). The API stores them hashed and
 * never returns them again, so this is the one chance to copy or download them.
 */
export function RecoveryCodes({ codes, onDone }: RecoveryCodesProps) {
  const dispatch = useAppDispatch();
  const text = codes.join('\n');

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      dispatch(showToast({ message: 'Recovery codes copied', type: 'success' }));
    } catch {
      dispatch(showToast({ message: "Couldn't copy. Download them instead.", type: 'error' }));
    }
  };

  const download = () => {
    const body =
      'PotatoAIHub recovery codes\n' +
      `Saved ${new Date().toISOString().slice(0, 10)}. Each code works once.\n` +
      'Use one when you sign in and cannot open your authenticator app.\n\n' +
      text + '\n';
    const url = URL.createObjectURL(new Blob([body], { type: 'text/plain' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = FILE_NAME;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div data-testid="recovery-codes">
      <p className="mb-3 text-sm text-gray-300">
        Save these recovery codes somewhere safe, such as a password manager. If you lose your phone,
        each code lets you sign in once. <strong className="text-white">This is the only time they are shown.</strong>
      </p>
      <ul
        aria-label="Recovery codes"
        className="mb-4 grid grid-cols-1 gap-x-6 gap-y-1.5 rounded-lg border border-surface-3 bg-surface-2 p-4 font-mono text-sm text-white min-[360px]:grid-cols-2"
      >
        {codes.map((c) => <li key={c} className="select-all">{c}</li>)}
      </ul>
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <Button type="button" variant="secondary" onClick={copy} className="min-h-11 sm:min-h-0">
          <Copy className="h-4 w-4" aria-hidden="true" /> Copy codes
        </Button>
        <Button type="button" variant="secondary" onClick={download} className="min-h-11 sm:min-h-0">
          <Download className="h-4 w-4" aria-hidden="true" /> Download .txt
        </Button>
        <Button type="button" onClick={onDone} className="min-h-11 sm:ml-auto sm:min-h-0">
          I&apos;ve saved them
        </Button>
      </div>
    </div>
  );
}
