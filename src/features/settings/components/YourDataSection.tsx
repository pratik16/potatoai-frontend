import { Link } from 'react-router-dom';
import { WhatWeStore } from '../../privacy/components/WhatWeStore';
import { ProcessorsList } from '../../privacy/components/ProcessorsList';
import { ExportPanel } from './data/ExportPanel';
import { DeleteAccountPanel } from './data/DeleteAccountPanel';

/** Settings > Your data (G04 + A15, contract phase3.md §2 and §6). */
export function YourDataSection() {
  return (
    <div>
      <h2 className="text-lg font-semibold text-white">Your data</h2>
      <p className="mb-6 text-sm text-gray-400">
        What we keep, who helps us run the service, and how to take it with you or delete it.{' '}
        <Link to="/data" className="text-potato-500 hover:text-potato-400">Public version of this page</Link>
      </p>
      <div className="flex flex-col gap-4">
        <ExportPanel />
        <DeleteAccountPanel />
        <section aria-labelledby="stored-heading" className="rounded-xl border border-surface-3 bg-surface-1 p-4 sm:p-5">
          <h3 id="stored-heading" className="mb-3 font-medium text-white">What we store</h3>
          <WhatWeStore />
        </section>
        <section aria-labelledby="processors-heading" className="rounded-xl border border-surface-3 bg-surface-1 p-4 sm:p-5">
          <h3 id="processors-heading" className="mb-3 font-medium text-white">Who processes it</h3>
          <ProcessorsList />
        </section>
      </div>
    </div>
  );
}
