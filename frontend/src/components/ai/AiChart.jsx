import { Bar, BarChart, LabelList, ResponsiveContainer, XAxis, YAxis } from 'recharts';

// Small horizontal bar chart. The numbers come from the backend, not from the AI text.
export function AiChart({ chart }) {
    return (
        <figure className="rounded-xl border border-[#E5DED2] bg-white p-3 dark:border-[#384232] dark:bg-[#252B20]">
            <figcaption className="mb-2 text-xs font-bold text-[#29291F] dark:text-[#F5F1E9]">{chart.title}</figcaption>
            <ResponsiveContainer width="100%" height={chart.items.length * 28 + 8}>
                <BarChart data={chart.items} layout="vertical" margin={{ top: 0, right: 44, left: 0, bottom: 0 }}>
                    <XAxis type="number" hide domain={[0, chart.unit === '%' ? 100 : 'dataMax']} />
                    <YAxis type="category" dataKey="name" width={96} tickLine={false} axisLine={false} interval={0} tick={{ fontSize: 11, fill: '#8C877A' }} />
                    <Bar dataKey="value" fill="#B9955B" radius={[0, 6, 6, 0]} barSize={14} isAnimationActive={false}>
                        <LabelList dataKey="value" position="right" formatter={(value) => `${value}${chart.unit}`} style={{ fontSize: 11, fill: '#8C877A' }} />
                    </Bar>
                </BarChart>
            </ResponsiveContainer>
        </figure>
    );
}
