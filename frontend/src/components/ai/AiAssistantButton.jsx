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
                        className="absolute right-0 top-0 flex h-full w-full max-w-md flex-col border-l border-[#384232] bg-gradient-to-b from-[#1C2318] via-[#151A12] to-[#0F130D] text-[#F5F1E9] shadow-[-24px_0_64px_rgba(0,0,0,0.7)]"
                    >
                        {/* Ambient 3D top glow */}
                        <div className="pointer-events-none absolute -top-20 right-10 h-44 w-44 rounded-full bg-[#C9A96E]/15 blur-3xl" />

                        <div className="relative flex items-center justify-between border-b border-[#384232] bg-[#1E251A]/80 px-4 py-3.5 shadow-[0_4px_20px_rgba(0,0,0,0.3)]">
                            <div className="flex items-center gap-3">
                                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#D3B98D] via-[#B9955B] to-[#8C6D38] text-[#161C14] shadow-[0_6px_18px_rgba(185,149,91,0.45),inset_0_1px_1px_rgba(255,255,255,0.45)]">
                                    <Sparkles size={17} />
                                </div>
                                <div>
                                    <h2 className="text-sm font-bold tracking-wide text-[#F5F1E9]">AI Assistant</h2>
                                    <p className="text-[10px] font-semibold uppercase tracking-widest text-[#D3B98D]/90">
                                        {ready ? 'Online · Neural Insights' : 'Configuration Required'}
                                    </p>
                                </div>
                            </div>
                            <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="rounded-xl border border-[#384232] bg-[#252B20] p-2 text-[#B8B3A7] hover:bg-[#30382B] hover:text-[#F5F1E9] shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] transition cursor-pointer">
                                <X size={17} />
                            </button>
                        </div>

                        <div className="relative flex-1 space-y-3 overflow-y-auto p-4">
                            {status && (
                                <p className="rounded-2xl border border-[#384232] bg-gradient-to-b from-[#232B1F] to-[#1A2017] p-3.5 text-xs font-medium text-[#F5F1E9] shadow-[0_10px_24px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.06)]">
                                    {status}
                                </p>
                            )}

                            {ready && summary && messages.length === 0 && (
                                <div className="rounded-2xl border border-[#384232] bg-gradient-to-b from-[#232B1F] to-[#1A2017] p-3.5 text-xs text-[#F5F1E9] shadow-[0_10px_24px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.06)]">
                                    <p className="mb-1 font-bold text-[#D3B98D]">{summary.title}</p>
                                    <p className="whitespace-pre-wrap break-words leading-relaxed text-[#D5D0C5]">{summary.text}</p>
                                </div>
                            )}

                            {ready && messages.length === 0 && (
                                <div className="space-y-2">
                                    <p className="text-xs font-medium text-[#B8B3A7]">Ask about your employees, teams, projects or your own time.</p>
                                    {EXAMPLES.map((example) => (
                                        <button key={example} type="button" onClick={() => send(example)} className="block w-full rounded-xl border border-[#384232] bg-gradient-to-b from-[#232B1F] to-[#1A2017] px-3.5 py-2.5 text-left text-xs font-medium text-[#F5F1E9] shadow-[0_6px_16px_rgba(0,0,0,0.35),inset_0_1px_0_rgba(255,255,255,0.06)] hover:-translate-y-0.5 hover:border-[#B9955B]/60 hover:text-white transition-all cursor-pointer">
                                            {example}
                                        </button>
                                    ))}
                                </div>
                            )}

                            {messages.map((message, index) => (
                                <div key={index} className={clsx('flex flex-col gap-2', message.role === 'user' ? 'items-end' : 'items-stretch')}>
                                    <p
                                        className={clsx(
                                            'whitespace-pre-wrap break-words rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed',
                                            message.role === 'user'
                                                ? 'max-w-[85%] bg-gradient-to-br from-[#C9A96E] to-[#9A7A42] font-semibold text-[#161C14] shadow-[0_8px_20px_rgba(185,149,91,0.3),inset_0_1px_0_rgba(255,255,255,0.35)]'
                                                : 'border border-[#384232] bg-gradient-to-b from-[#232B1F] to-[#1A2017] text-[#F5F1E9] shadow-[0_8px_20px_rgba(0,0,0,0.4),inset_0_1px_0_rgba(255,255,255,0.06)]',
                                            message.role === 'assistant' && message.failed && 'text-rose-400 border-rose-500/30'
                                        )}
                                    >
                                        {message.content}
                                    </p>
                                    {message.charts?.map((chart) => <AiChart key={chart.title} chart={chart} />)}
                                </div>
                            ))}

                            {busy && (
                                <div className="inline-flex items-center gap-2 rounded-xl border border-[#B9955B]/30 bg-[#B9955B]/10 px-3 py-1.5 text-xs font-medium text-[#D3B98D]">
                                    <span className="h-2 w-2 animate-pulse rounded-full bg-[#D3B98D]" />
                                    Thinking...
                                </div>
                            )}

                            <button type="button" onClick={openControl} className="inline-flex items-center gap-2 rounded-xl border border-[#384232] bg-[#232B1F] px-3 py-1.5 text-xs font-bold text-[#D3B98D] hover:border-[#B9955B]/60 hover:bg-[#2B3426] shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] transition cursor-pointer">
                                <Settings size={14} />
                                Open AI Control
                            </button>
                            <div ref={endRef} />
                        </div>

                        <form
                            onSubmit={(event) => { event.preventDefault(); send(input); }}
                            className="flex items-center gap-2 border-t border-[#384232] bg-[#131811] p-3.5 shadow-[0_-8px_24px_rgba(0,0,0,0.4)]"
                        >
                            <input
                                type="text"
                                value={input}
                                onChange={(event) => setInput(event.target.value)}
                                maxLength={1000}
                                disabled={!ready}
                                placeholder={ready ? 'Ask a question...' : 'Chat is not available yet'}
                                className="h-10 flex-1 rounded-xl border border-[#384232] bg-[#1A2017] px-3.5 text-xs text-[#F5F1E9] placeholder:text-[#777367] shadow-[inset_0_2px_6px_rgba(0,0,0,0.5)] outline-none focus:border-[#B9955B] disabled:opacity-50"
                            />
                            <button type="submit" disabled={!ready || busy || !input.trim()} aria-label="Send" className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#D3B98D] to-[#A17D45] text-[#161C14] shadow-[0_6px_16px_rgba(185,149,91,0.4),inset_0_1px_0_rgba(255,255,255,0.35)] hover:brightness-110 active:scale-95 transition disabled:opacity-40 disabled:shadow-none cursor-pointer">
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
