import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { Sparkles, X, Send, Settings } from 'lucide-react';
import { clsx } from 'clsx';
import { AiChart } from './AiChart';
import aiService from '../../services/aiService';

const EXAMPLES = [
    'How productive was the company today?',
    'Who had the most idle time this week?',
    'Which tasks are overdue?'
];

// Navbar entry point for the AI assistant. Render it for admins only;
// the backend rejects every AI request from other roles.
export function AiAssistantButton() {
    const navigate = useNavigate();
    const [open, setOpen] = useState(false);
    const [settings, setSettings] = useState(null);
    const [error, setError] = useState('');
    const [messages, setMessages] = useState([]);
    const [input, setInput] = useState('');
    const [busy, setBusy] = useState(false);
    const [summary, setSummary] = useState(null);
    const endRef = useRef(null);

    useEffect(() => {
        endRef.current?.scrollIntoView({ block: 'end' });
    }, [messages, busy, open]);

    // Read the settings on every open, so a change made in AI Control shows up
    useEffect(() => {
        if (!open) return undefined;
        setSettings(null);
        setError('');
        aiService.getSummary()
            .then((data) => setSummary(data.latest))
            .catch(() => setSummary(null)); // the chat works without summaries
        aiService.getSettings()
            .then(setSettings)
            .catch((err) => setError(err.userMessage || 'Could not load the AI assistant'));

        const closeOnEscape = (event) => { if (event.key === 'Escape') setOpen(false); };
        document.addEventListener('keydown', closeOnEscape);
        return () => document.removeEventListener('keydown', closeOnEscape);
    }, [open]);

    const openControl = () => {
        setOpen(false);
        navigate('/admin/settings/ai-control');
    };

    const ready = Boolean(settings?.enabled && settings?.apiKeyConfigured);

    let status = '';
    if (error) status = error;
    else if (!settings) status = 'Loading...';
    else if (!settings.enabled) status = 'The AI assistant is turned off. Turn it on in AI Control.';
    else if (!settings.apiKeyConfigured) status = 'The AI assistant is on, but no API key is set on the server.';

    const send = async (text) => {
        const question = text.trim();
        if (!question || busy || !ready) return;
        // Only answered questions are sent back as context
        const history = messages.filter((m) => !m.failed).slice(-10).map((m) => ({ role: m.role, content: m.content.slice(0, 8000) }));
        const mine = { role: 'user', content: question };
        setMessages((current) => [...current, mine]);
        setInput('');
        setBusy(true);
        try {
            const { answer, charts } = await aiService.ask(question, history);
            setMessages((current) => [...current, { role: 'assistant', content: answer, charts }]);
        } catch (err) {
            setMessages((current) => [
                ...current.map((m) => (m === mine ? { ...m, failed: true } : m)),
                { role: 'assistant', content: err.userMessage || 'Could not get an answer', failed: true }
            ]);
        } finally {
            setBusy(false);
        }
    };

    return (
        <>
            <button
                type="button"
                onClick={() => setOpen(true)}
                className={clsx(
                    'flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-xs font-bold transition-all active:scale-95 cursor-pointer',
                    open ? 'bg-[#B9955B] text-white' : 'bg-[#30382B] text-white hover:bg-[#3C4536]'
                )}
                title="AI Assistant"
                aria-label="Open AI Assistant"
            >
                <Sparkles size={16} className="text-[#D3B98D]" />
                <span className="hidden sm:inline">AI Assistant</span>
            </button>

            {/* Portal: the header's backdrop blur would otherwise trap a fixed panel inside it */}
            {open && createPortal(
                <div className="fixed inset-0 z-[150]">
                    <div className="absolute inset-0 bg-slate-900/40" onClick={() => setOpen(false)} />
                    <aside
                        role="dialog"
                        aria-modal="true"
                        aria-label="AI Assistant"
                        className="absolute right-0 top-0 flex h-full w-full max-w-md flex-col border-l border-[#E5DED2] bg-[#FBF9F5] shadow-2xl dark:border-[#384232] dark:bg-[#1A1F18]"
                    >
                        <div className="flex items-center justify-between border-b border-[#E5DED2] px-4 py-3 dark:border-[#384232]">
                            <div className="flex items-center gap-2 text-[#29291F] dark:text-[#F5F1E9]">
                                <Sparkles size={18} className="text-[#B9955B]" />
                                <h2 className="text-sm font-bold">AI Assistant</h2>
                            </div>
                            <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="rounded-lg p-2 text-[#777367] hover:bg-[#EEE8DD] dark:hover:bg-[#283025] cursor-pointer">
                                <X size={18} />
                            </button>
                        </div>

                        <div className="flex-1 space-y-3 overflow-y-auto p-4">
                            {status && (
                                <p className="rounded-xl border border-[#E5DED2] bg-white p-3 text-xs font-medium text-[#29291F] dark:border-[#384232] dark:bg-[#252B20] dark:text-[#F5F1E9]">
                                    {status}
                                </p>
                            )}

                            {ready && summary && messages.length === 0 && (
                                <div className="rounded-xl border border-[#E5DED2] bg-white p-3 text-xs text-[#29291F] dark:border-[#384232] dark:bg-[#252B20] dark:text-[#F5F1E9]">
                                    <p className="mb-1 font-bold">{summary.title}</p>
                                    <p className="whitespace-pre-wrap break-words leading-relaxed">{summary.text}</p>
                                </div>
                            )}

                            {ready && messages.length === 0 && (
                                <div className="space-y-2">
                                    <p className="text-xs font-medium text-[#777367] dark:text-[#B8B3A7]">Ask about your employees, teams, projects or your own time.</p>
                                    {EXAMPLES.map((example) => (
                                        <button key={example} type="button" onClick={() => send(example)} className="block w-full rounded-xl border border-[#E5DED2] bg-white px-3 py-2 text-left text-xs font-medium text-[#29291F] hover:bg-[#EEE8DD] dark:border-[#384232] dark:bg-[#252B20] dark:text-[#F5F1E9] cursor-pointer">
                                            {example}
                                        </button>
                                    ))}
                                </div>
                            )}

                            {messages.map((message, index) => (
                                <div key={index} className={clsx('flex flex-col gap-2', message.role === 'user' ? 'items-end' : 'items-stretch')}>
                                    <p
                                        className={clsx(
                                            'whitespace-pre-wrap break-words rounded-xl px-3 py-2 text-xs leading-relaxed',
                                            message.role === 'user'
                                                ? 'max-w-[85%] bg-[#30382B] text-white'
                                                : 'border border-[#E5DED2] bg-white text-[#29291F] dark:border-[#384232] dark:bg-[#252B20] dark:text-[#F5F1E9]',
                                            message.role === 'assistant' && message.failed && 'text-rose-600 dark:text-rose-400'
                                        )}
                                    >
                                        {message.content}
                                    </p>
                                    {message.charts?.map((chart) => <AiChart key={chart.title} chart={chart} />)}
                                </div>
                            ))}

                            {busy && <p className="text-xs font-medium text-[#777367] dark:text-[#B8B3A7]">Thinking...</p>}

                            <button type="button" onClick={openControl} className="flex items-center gap-2 text-xs font-bold text-[#8C6D38] hover:underline dark:text-[#D3B98D] cursor-pointer">
                                <Settings size={14} />
                                Open AI Control
                            </button>
                            <div ref={endRef} />
                        </div>

                        <form
                            onSubmit={(event) => { event.preventDefault(); send(input); }}
                            className="flex items-center gap-2 border-t border-[#E5DED2] p-3 dark:border-[#384232]"
                        >
                            <input
                                type="text"
                                value={input}
                                onChange={(event) => setInput(event.target.value)}
                                maxLength={1000}
                                disabled={!ready}
                                placeholder={ready ? 'Ask a question' : 'Chat is not available yet'}
                                className="h-10 flex-1 rounded-xl border border-[#E5DED2] bg-white px-3 text-xs text-[#29291F] outline-none focus:border-[#B9955B] disabled:bg-[#EEE8DD] dark:border-[#384232] dark:bg-[#252B20] dark:text-[#F5F1E9]"
                            />
                            <button type="submit" disabled={!ready || busy || !input.trim()} aria-label="Send" className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#30382B] text-white disabled:opacity-50 cursor-pointer">
                                <Send size={16} />
                            </button>
                        </form>
                    </aside>
                </div>,
                document.body
            )}
        </>
    );
}
