import { useEffect, useState } from 'react';
import aiService from '../../services/aiService';
import { toast } from '../../utils/toastManager';

const card = 'rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 shadow-sm p-5';

export function AiSummaryCard() {
    const [data, setData] = useState(null);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        aiService.getSummary()
            .then(setData)
            .catch((err) => setError(err.userMessage || 'Could not load the auto summary'));
    }, []);

    const run = async (work, message) => {
        setBusy(true);
        try {
            setData(await work());
            toast.success(message);
        } catch {
            // The API client already shows the error
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className={card}>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">Auto summary</h2>
            <p className="text-xs text-slate-500 mt-1">
                Daily covers yesterday. Weekly covers last week. Created after 8 AM while the server is running.
                Each summary uses one question from the daily limit and your OpenAI credit.
            </p>

            {error && <p className="mt-3 text-xs font-semibold text-rose-600">{error}</p>}

            {data && (
                <>
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                        <select
                            aria-label="Auto summary frequency"
                            value={data.frequency}
                            disabled={busy}
                            onChange={(e) => run(() => aiService.setSummaryFrequency(e.target.value), 'Saved')}
                            className="h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-sm text-slate-900 dark:text-white"
                        >
                            <option value="OFF">Off</option>
                            <option value="DAILY">Daily</option>
                            <option value="WEEKLY">Weekly</option>
                        </select>
                        <button
                            type="button"
                            disabled={busy}
                            onClick={() => run(aiService.runSummary, 'Summary created')}
                            className="h-9 px-4 rounded-xl bg-primary-600 text-white text-xs font-bold disabled:opacity-60 cursor-pointer"
                        >
                            {busy ? 'Please wait...' : 'Generate now'}
                        </button>
                    </div>

                    {data.latest ? (
                        <div className="mt-4 rounded-xl border border-slate-100 dark:border-slate-800 p-3">
                            <p className="text-xs font-bold text-slate-900 dark:text-white">{data.latest.title}</p>
                            <p className="mt-1.5 text-xs leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-wrap break-words">{data.latest.text}</p>
                        </div>
                    ) : (
                        <p className="mt-3 text-xs text-slate-500">No summary yet.</p>
                    )}
                </>
            )}
        </div>
    );
}
