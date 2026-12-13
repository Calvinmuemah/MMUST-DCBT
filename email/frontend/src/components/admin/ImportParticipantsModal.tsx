import React, { useEffect, useState } from 'react';
import { Upload, X } from 'lucide-react';
import { apiRequest } from '../../lib/apiClient';
import type { ImportPreviewResponse, ParticipantCollection } from '../../types/api';
import { useToast } from '../common/ToastContext';

export function ImportParticipantsModal({
  open,
  onClose,
  onImported
}: {
  open: boolean;
  onClose: () => void;
  onImported: () => void;
}) {
  const { addToast } = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [batchNumber, setBatchNumber] = useState('');
  const [collections, setCollections] = useState<ParticipantCollection[]>([]);
  const [loadingCollections, setLoadingCollections] = useState(false);
  const [collectionsError, setCollectionsError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ImportPreviewResponse | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoadingCollections(true);
    setCollectionsError(null);
    void apiRequest<{ collections: ParticipantCollection[] }>('/admin/email-campaigns')
      .then((data) => {
        if (!cancelled) setCollections(data.collections ?? []);
      })
      .catch((err) => {
        if (!cancelled) {
          setCollectionsError(err instanceof Error ? err.message : 'Could not load existing batches');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingCollections(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  const nextBatchNumber = collections.reduce(
    (highest, collection) => Math.max(highest, collection.batch_number),
    0
  ) + 1;

  if (!open) return null;

  const handlePreview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return;
    setLoadingPreview(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      if (batchNumber) formData.append('batchNumber', batchNumber);
      const data = await apiRequest<ImportPreviewResponse>('/admin/participants/import/preview', {
        method: 'POST',
        body: formData
      });
      setPreview(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to validate import file');
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleCommit = async () => {
    if (!preview || preview.validRows.length === 0) return;
    setCommitting(true);
    setError(null);
    try {
      const res = await apiRequest<{
        importedCount: number;
        skippedDuplicates: number;
        updatedBatchCount: number;
      }>(
        '/admin/participants/import',
        {
          method: 'POST',
          body: JSON.stringify({ rows: preview.validRows })
        }
      );
      addToast(
        'success',
        `Imported ${res.importedCount} participants and assigned ${res.updatedBatchCount} existing participants to batches (${res.skippedDuplicates} duplicates skipped).`
      );
      setFile(null);
      setBatchNumber('');
      setPreview(null);
      onImported();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setCommitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Import Sampled Participants</h2>
            <p className="text-xs text-slate-500">
              Upload CSV or Excel (.xlsx). The workbook’s Batch_No column is ignored; choose a batch here to group every row from this file for campaign targeting. Re-uploading a matching file assigns the selected batch to already imported participants. Missing programme or year values are recorded as “Not provided”.
            </p>
          </div>
          <button type="button" onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handlePreview(e)} className="mt-5 space-y-4">
          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              {error}
            </div>
          )}
          {collectionsError && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              Could not load existing batches. Refresh this page before creating a new batch. ({collectionsError})
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-[1fr_220px_auto] sm:items-end">
            <input
              type="file"
              accept=".csv,.xlsx"
              onChange={(e) => {
                setFile(e.target.files?.[0] ?? null);
                setPreview(null);
              }}
              className="block w-full text-sm text-slate-600 file:mr-4 file:rounded-lg file:border-0 file:bg-brand-50 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-brand-800 hover:file:bg-brand-100"
            />
            <label className="block text-xs font-medium text-slate-700">
              Batch / Collection
              <select
                value={batchNumber}
                disabled={loadingCollections || Boolean(collectionsError)}
                onChange={(e) => {
                  setBatchNumber(e.target.value);
                  setPreview(null);
                }}
                className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">No collection</option>
                {collections.map((collection) => (
                  <option key={collection.batch_number} value={collection.batch_number}>
                    Batch {collection.batch_number} ({collection.participant_count})
                  </option>
                ))}
                <option value={nextBatchNumber}>Batch {nextBatchNumber} (new)</option>
              </select>
              <button
                type="button"
                disabled={loadingCollections || Boolean(collectionsError)}
                onClick={() => {
                  setBatchNumber(String(nextBatchNumber));
                  setPreview(null);
                }}
                className="mt-2 text-xs font-semibold text-brand-700 hover:text-brand-900 disabled:cursor-not-allowed disabled:opacity-50"
              >
                + Create Batch {nextBatchNumber}
              </button>
              {batchNumber && !collections.some((collection) => collection.batch_number === Number(batchNumber)) && (
                <p className="mt-1 text-[11px] text-slate-500">
                  This batch is created when you import the file.
                </p>
              )}
            </label>
            <button
              type="submit"
              disabled={!file || loadingPreview}
              className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-slate-800 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-900 disabled:opacity-50"
            >
              <Upload className="h-4 w-4" />
              {loadingPreview ? 'Validating...' : 'Validate & Preview'}
            </button>
          </div>
        </form>

        {preview && (
          <div className="mt-6 space-y-5">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              <div className="rounded-lg border border-slate-200 p-3">
                <span className="text-xs text-slate-500">Records Found</span>
                <p className="text-lg font-bold text-slate-900">{preview.summary.recordsFound}</p>
              </div>
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
                <span className="text-xs text-emerald-700">Valid</span>
                <p className="text-lg font-bold text-emerald-900">{preview.summary.validRecords}</p>
              </div>
              <div className="rounded-lg border border-red-200 bg-red-50 p-3">
                <span className="text-xs text-red-700">Invalid</span>
                <p className="text-lg font-bold text-red-900">{preview.summary.invalidRecords}</p>
              </div>
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                <span className="text-xs text-amber-700">Duplicates</span>
                <p className="text-lg font-bold text-amber-900">{preview.summary.duplicateRecords}</p>
              </div>
              <div className="rounded-lg border border-brand-200 bg-brand-50 p-3">
                <span className="text-xs text-brand-700">Ready to Import</span>
                <p className="text-lg font-bold text-brand-900">{preview.summary.readyForImport}</p>
              </div>
            </div>

            {preview.invalidRows.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold text-red-800">
                  Invalid Records ({preview.invalidRows.length}) — Not Discarded Silently
                </h3>
                <div className="mt-2 max-h-40 overflow-y-auto rounded-lg border border-red-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-red-50 text-red-900">
                      <tr>
                        <th className="px-3 py-2">Row</th>
                        <th className="px-3 py-2">Errors</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-red-100">
                      {preview.invalidRows.map((r) => (
                        <tr key={r.rowNumber}>
                          <td className="px-3 py-2 font-mono">{r.rowNumber}</td>
                          <td className="px-3 py-2 text-red-700">{r.errors.join('; ')}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {preview.duplicateRows.length > 0 && (
              <div>
                <h3 className="text-sm font-semibold text-amber-800">
                  Duplicate Records ({preview.duplicateRows.length})
                </h3>
                <div className="mt-2 max-h-40 overflow-y-auto rounded-lg border border-amber-200">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-amber-50 text-amber-900">
                      <tr>
                        <th className="px-3 py-2">Row</th>
                        <th className="px-3 py-2">Reason</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-amber-100">
                      {preview.duplicateRows.map((r) => (
                        <tr key={r.rowNumber}>
                          <td className="px-3 py-2 font-mono">{r.rowNumber}</td>
                          <td className="px-3 py-2 text-amber-800">{r.reason}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="flex justify-end gap-3 border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={preview.validRows.length === 0 || committing}
                onClick={() => void handleCommit()}
                className="rounded-lg bg-brand-700 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-800 disabled:opacity-50"
              >
                {committing
                  ? 'Importing...'
                  : `Import / Assign Batch (${preview.validRows.length})`}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
